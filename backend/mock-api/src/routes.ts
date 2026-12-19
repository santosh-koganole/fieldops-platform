import { Router } from 'express';
import { TASK_PRIORITIES, TASK_STATUSES, type ListResponse, type Task, type TaskQuery } from '@fieldops/shared-types';
import { AppError } from './errors';
import { authenticate, currentActor, requireRole } from './middleware/auth';
import type { AuthService } from './services/authService';
import type { TaskService } from './services/taskService';
import { toPublicUser, type UserRepository } from './store/repositories';
import {
  optionalGeoPoint,
  optionalNonNegative,
  optionalOneOf,
  optionalString,
  optionalUuid,
  requireIsoDate,
  requireLocation,
  requireOneOf,
  requireString,
  requireVersion,
} from './validation';

interface Deps {
  auth: AuthService;
  tasks: TaskService;
  users: UserRepository;
}

// Routes = the HTTP layer only: parse and validate input, call a service, shape the response.
// Express 5 forwards rejected promises to the error handler, so no try/catch or asyncHandler is needed.
export function createApiRouter({ auth, tasks, users }: Deps): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', serverTime: new Date().toISOString() });
  });

  router.post('/auth/login', async (req, res) => {
    const body = req.body ?? {};
    res.json(await auth.login({ email: requireString(body.email, 'email'), password: requireString(body.password, 'password') }));
  });

  // Everything below requires a valid Bearer token.
  router.use(authenticate);

  router.get('/auth/me', async (req, res) => {
    const user = await users.findById(currentActor(req).id);
    if (!user) throw new AppError('UNAUTHORIZED', 'User no longer exists');
    res.json(toPublicUser(user));
  });

  router.get('/users', requireRole('manager'), async (_req, res) => {
    res.json((await users.findAll()).map(toPublicUser));
  });

  router.get('/dashboard/stats', async (req, res) => {
    res.json(await tasks.stats(currentActor(req)));
  });

  router.get('/tasks', async (req, res) => {
    // Take serverTime BEFORE reading, so a write during the read is picked up by the next delta sync.
    const serverTime = new Date().toISOString();
    const q = req.query;
    const query: TaskQuery = {
      search: optionalString(q.search),
      status: optionalOneOf(q.status, TASK_STATUSES, 'status'),
      priority: optionalOneOf(q.priority, TASK_PRIORITIES, 'priority'),
      assigneeId: optionalString(q.assigneeId),
      updatedSince: q.updatedSince === undefined ? undefined : requireIsoDate(q.updatedSince, 'updatedSince'),
    };
    const body: ListResponse<Task> = { items: await tasks.list(currentActor(req), query), serverTime };
    res.json(body);
  });

  router.get('/tasks/:id', async (req, res) => {
    res.json(await tasks.get(currentActor(req), req.params.id));
  });

  router.post('/tasks', requireRole('manager'), async (req, res) => {
    const body = req.body ?? {};
    const task = await tasks.create(currentActor(req), {
      title: requireString(body.title, 'title', 200),
      description: optionalString(body.description) ?? '',
      priority: requireOneOf(body.priority, TASK_PRIORITIES, 'priority'),
      location: requireLocation(body.location),
      dueDate: requireIsoDate(body.dueDate, 'dueDate'),
      assigneeId: optionalString(body.assigneeId) ?? null,
    });
    res.status(201).location(`/api/v1/tasks/${task.id}`).json(task);
  });

  router.patch('/tasks/:id/status', async (req, res) => {
    const body = req.body ?? {};
    res.json(
      await tasks.updateStatus(currentActor(req), req.params.id, {
        status: requireOneOf(body.status, TASK_STATUSES, 'status'),
        version: requireVersion(body.version),
      }),
    );
  });

  router.patch('/tasks/:id/assign', requireRole('manager'), async (req, res) => {
    const body = req.body ?? {};
    res.json(
      await tasks.assign(currentActor(req), requireString(req.params.id, 'id'), {
        assigneeId: body.assigneeId === null ? null : requireString(body.assigneeId, 'assigneeId'),
        version: requireVersion(body.version),
      }),
    );
  });

  router.post('/tasks/:id/attachments', async (req, res) => {
    const body = req.body ?? {};
    const task = await tasks.addAttachment(currentActor(req), req.params.id, {
      id: optionalUuid(body.id, 'id'),
      mimeType: requireOneOf(body.mimeType, ['image/jpeg', 'image/png'] as const, 'mimeType'),
      dataBase64: requireString(body.dataBase64, 'dataBase64', 15_000_000),
      capturedAt: requireIsoDate(body.capturedAt, 'capturedAt'),
      location: optionalGeoPoint(body.location, 'location'),
      accuracy: optionalNonNegative(body.accuracy, 'accuracy'),
      locationAt: body.locationAt == null ? null : requireIsoDate(body.locationAt, 'locationAt'),
      note: optionalString(body.note) ?? null,
    });
    res.status(201).json(task);
  });

  return router;
}