import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  Actor,
  AssignTaskRequest,
  ConflictDetails,
  CreateTaskRequest,
  DashboardStats,
  Task,
  TaskAttachment,
  TaskQuery,
  UpdateTaskStatusRequest,
  UploadAttachmentRequest,
} from '@fieldops/shared-types';
import {
  canTransition,
  canViewTask,
  computeDashboardStats,
  filterTasks,
  hasStatusPermission,
  isTerminalStatus,
  sortTasks,
} from '@fieldops/business-logic';
import { AppError } from '../errors';
import type { TaskRepository, UserRepository } from '../store/repositories';

export class TaskService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly users: UserRepository,
    private readonly uploadsDir: string,
  ) {}

  async list(actor: Actor, query: TaskQuery): Promise<Task[]> {
    const visible = (await this.tasks.findAll()).filter((task) => canViewTask(actor, task));
    return sortTasks(filterTasks(visible, query));
  }

  async get(actor: Actor, id: string): Promise<Task> {
    const task = await this.tasks.findById(id);
    // 404 rather than 403: don't reveal that the task exists.
    if (!task || !canViewTask(actor, task)) throw new AppError('NOT_FOUND', `Task ${id} not found`);
    return task;
  }

  async create(actor: Actor, input: CreateTaskRequest): Promise<Task> {
    if (input.assigneeId) await this.assertTechnician(input.assigneeId);
    const now = new Date().toISOString();
    return this.tasks.insert({
      id: randomUUID(),
      title: input.title,
      description: input.description,
      priority: input.priority,
      location: input.location,
      dueDate: input.dueDate,
      assigneeId: input.assigneeId ?? null,
      status: 'pending',
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
      version: 1,
      attachments: [],
    });
  }

  async updateStatus(actor: Actor, id: string, { status, version }: UpdateTaskStatusRequest): Promise<Task> {
    const task = await this.get(actor, id);
    // Idempotent: a replayed offline request whose change already landed succeeds.
    if (task.status === status) return task;
    this.assertVersion(task, version);
    if (!canTransition(task.status, status)) {
      throw new AppError('VALIDATION_ERROR', `Cannot change status from ${task.status} to ${status}`);
    }
    if (!hasStatusPermission(actor, task, status)) {
      throw new AppError('FORBIDDEN', 'You cannot make this status change');
    }
    return this.save(task, { status });
  }

  async assign(actor: Actor, id: string, { assigneeId, version }: AssignTaskRequest): Promise<Task> {
    const task = await this.get(actor, id);
    this.assertVersion(task, version);
    if (isTerminalStatus(task.status)) throw new AppError('VALIDATION_ERROR', `Cannot reassign a ${task.status} task`);
    if (assigneeId) await this.assertTechnician(assigneeId);
    return this.save(task, { assigneeId });
  }

  /**
   * Append-only, so no version check: two photos can't conflict.
   * Idempotent when the client sends an id: a replayed offline upload returns the task unchanged.
   */
  async addAttachment(actor: Actor, id: string, input: UploadAttachmentRequest): Promise<Task> {
    const isDuplicate = (t: Task) => input.id !== undefined && t.attachments.some((a) => a.id === input.id);
    const before = await this.get(actor, id);
    if (isDuplicate(before)) return before;

    const bytes = Buffer.from(input.dataBase64, 'base64');
    if (bytes.length === 0) throw new AppError('VALIDATION_ERROR', 'dataBase64 is empty or invalid');

    const fileName = `${randomUUID()}.${input.mimeType === 'image/png' ? 'png' : 'jpg'}`;
    await mkdir(this.uploadsDir, { recursive: true });
    const filePath = path.join(this.uploadsDir, fileName);
    await writeFile(filePath, bytes);

    // Read again: another upload may have finished while the file was being written.
    const task = await this.get(actor, id);
    if (isDuplicate(task)) {
      await rm(filePath, { force: true });
      return task;
    }

    const attachment: TaskAttachment = {
      id: input.id ?? randomUUID(),
      taskId: task.id,
      url: `/uploads/${fileName}`,
      mimeType: input.mimeType,
      capturedAt: input.capturedAt,
      capturedBy: actor.id,
      location: input.location ?? null,
      accuracy: input.accuracy ?? null,
      locationAt: input.locationAt ?? null,
      note: input.note ?? null,
    };
    return this.save(task, { attachments: [...task.attachments, attachment] });
  }

  async stats(actor: Actor): Promise<DashboardStats> {
    return computeDashboardStats(await this.list(actor, {}));
  }

  private assertVersion(task: Task, version: number): void {
    if (task.version !== version) {
      const details: ConflictDetails = { serverTask: task };
      throw new AppError('CONFLICT', 'Task was changed by someone else', details);
    }
  }

  private async assertTechnician(userId: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user || user.role !== 'technician') throw new AppError('VALIDATION_ERROR', `${userId} is not a technician`);
  }

  // With MySQL this becomes UPDATE ... SET version = version + 1 WHERE id = ? AND version = ?
  // (0 rows affected -> 409), which makes the check-and-write atomic.
  private save(task: Task, changes: Partial<Task>): Promise<Task> {
    return this.tasks.update({ ...task, ...changes, version: task.version + 1, updatedAt: new Date().toISOString() });
  }
}