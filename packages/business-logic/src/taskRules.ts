import type { Actor, Task, TaskStatus } from '@fieldops/shared-types';

/** A state machine: the only legal status changes. */
export const ALLOWED_TRANSITIONS: Readonly<Record<TaskStatus, readonly TaskStatus[]>> = {
  pending: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'pending', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function isTerminalStatus(status: TaskStatus): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}

export function isOverdue(task: Task, now: Date = new Date()): boolean {
  return !isTerminalStatus(task.status) && Date.parse(task.dueDate) < now.getTime();
}

export function canViewTask(actor: Actor, task: Task): boolean {
  return actor.role === 'manager' || task.assigneeId === actor.id;
}

/** Managers may make any legal change; technicians only on their own tasks and never cancel. */
export function hasStatusPermission(actor: Actor, task: Task, to: TaskStatus): boolean {
  if (actor.role === 'manager') return true;
  return task.assigneeId === actor.id && to !== 'cancelled';
}