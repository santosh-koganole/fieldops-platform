import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ApiError } from '@fieldops/api-client';
import type { Task, TaskStatus, UploadAttachmentRequest } from '@fieldops/shared-types';
import type { OfflineStore } from './offlineStore';
import { openOfflineSession, withPendingStatus, type OfflineApi } from './session';

const USER = 'u-1';
const fix = { latitude: 12.97, longitude: 77.59, accuracy: 8, at: '2026-12-19T09:59:50.000Z' };
const photo = (taskId: string) => ({
  taskId,
  mimeType: 'image/jpeg' as const,
  dataBase64: 'original',
  capturedAt: '2026-12-19T10:00:00.000Z',
  fix: null,
});

function memoryStore(files = new Map<string, string>()) {
  const store: OfflineStore = {
    read: async (path) => files.get(path) ?? null,
    write: async (path, text) => void files.set(path, text),
    remove: async (path) => void files.delete(path),
    list: async (folder) => [...files.keys()].filter((p) => p.startsWith(`${folder}/`)).map((p) => p.slice(folder.length + 1)),
  };
  return { store, files };
}

function newTask(id: string): Task {
  return {
    id,
    title: id,
    description: '',
    status: 'pending',
    priority: 'low',
    assigneeId: USER,
    location: { latitude: 12.97, longitude: 77.59, address: 'Bengaluru' },
    dueDate: '2026-12-20T00:00:00.000Z',
    createdBy: 'm-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    version: 1,
    attachments: [],
  };
}

const offline = () => new ApiError('NETWORK_ERROR', 'offline');

/** Follows the same rules as the real API: version check, idempotent status, attachments de-duplicated by id. */
function fakeServer(...ids: string[]) {
  const tasks = new Map(ids.map((id) => [id, newTask(id)]));
  const uploads: UploadAttachmentRequest[] = [];
  const server = {
    tasks,
    uploads,
    /** Thrown before the request is handled. */
    failBefore: (_taskId: string): Error | null => null,
    /** Thrown after it was handled: the answer got lost. */
    failAfter: (): Error | null => null,
  };
  const save = (task: Task) => (tasks.set(task.id, { ...task, version: task.version + 1 }), tasks.get(task.id)!);
  async function handle<T>(taskId: string, fn: () => T): Promise<T> {
    const before = server.failBefore(taskId);
    if (before) throw before;
    const result = fn();
    const after = server.failAfter();
    if (after) throw after;
    return structuredClone(result);
  }
  const api: OfflineApi = {
    tasks: {
      list: () => handle('', () => ({ items: [...tasks.values()], serverTime: '' })),
      get: (id) => handle(id, () => tasks.get(id)!),
      updateStatus: (id, { status, version }) =>
        handle(id, () => {
          const task = tasks.get(id)!;
          if (task.status === status) return task;
          if (task.version !== version) throw new ApiError('CONFLICT', 'changed', 409, { serverTask: task });
          return save({ ...task, status });
        }),
      addAttachment: (id, body) =>
        handle(id, () => {
          uploads.push(body);
          const task = tasks.get(id)!;
          if (task.attachments.some((a) => a.id === body.id)) return task;
          const attachment = { ...body, id: body.id!, taskId: id, url: '', capturedBy: USER, location: body.location ?? null, note: null };
          return save({ ...task, attachments: [...task.attachments, attachment] });
        }),
    },
    dashboard: { stats: () => Promise.reject(offline()) },
  };
  return { server, api };
}

async function setup(...ids: string[]) {
  const { server, api } = fakeServer(...ids);
  const { store, files } = memoryStore();
  const open = () => openOfflineSession({ store, api, userId: USER, newId: randomUUID });
  return { server, files, open, session: await open() };
}

const statuses = (status: TaskStatus) => status;

test('a photo taken offline is sent once, with its original time, position and stamped image', async (t) => {
  const { server, files, session } = await setup('t1');
  t.after(session.close);
  server.failBefore = offline;
  const id = await session.addPhoto(photo('t1'));
  await session.finishPhoto(id, { stampedBase64: 'stamped', fix });
  await session.sync();
  assert.equal(server.uploads.length, 0);
  assert.equal(session.getState().items.length, 1);

  server.failBefore = () => null;
  await session.sync();
  assert.equal(session.getState().items.length, 0);
  assert.equal(server.uploads.length, 1);
  assert.deepEqual(server.uploads[0], {
    id,
    mimeType: 'image/jpeg',
    dataBase64: 'stamped',
    capturedAt: '2026-12-19T10:00:00.000Z',
    location: { latitude: 12.97, longitude: 77.59 },
    accuracy: 8,
    locationAt: fix.at,
  });
  assert.deepEqual([...files.keys()].filter((f) => f.startsWith('outbox/')), []);
});

test('a lost response does not create a second photo', async (t) => {
  const { server, session } = await setup('t1');
  t.after(session.close);
  server.failAfter = () => new ApiError('TIMEOUT', 'no answer');
  await session.finishPhoto(await session.addPhoto(photo('t1')), { fix });
  await session.sync();
  assert.equal(session.getState().items.length, 1);

  server.failAfter = () => null;
  await session.sync();
  assert.ok(server.uploads.length >= 2);
  assert.equal(server.tasks.get('t1')!.attachments.length, 1);
  assert.equal(session.getState().items.length, 0);
});

test('a photo survives the app being closed while waiting for GPS', async (t) => {
  const { server, open, session } = await setup('t1');
  await session.addPhoto({ ...photo('t1'), fix });
  await session.sync();
  assert.equal(server.uploads.length, 0, 'not sent before it is finished');
  session.close();

  const reopened = await open();
  t.after(reopened.close);
  await reopened.sync();
  assert.equal(server.uploads[0]?.dataBase64, 'original');
  assert.deepEqual(server.uploads[0]?.location, { latitude: 12.97, longitude: 77.59 });
});

test('a half-written record is recovered from its second copy', async (t) => {
  const { server, files, open, session } = await setup('t1');
  const id = await session.addPhoto(photo('t1'));
  session.close();
  files.set(`outbox/${USER}/${id}.json`, '{"id":"');

  const reopened = await open();
  t.after(reopened.close);
  await reopened.sync();
  assert.equal(server.uploads.length, 1);
});

test('a server error on one task is retried and does not block another task', async (t) => {
  const { server, session } = await setup('t1', 't2');
  t.after(session.close);
  server.failBefore = (taskId) => (taskId === 't1' ? new ApiError('INTERNAL_ERROR', 'oops', 500) : null);
  for (const taskId of ['t1', 't2']) await session.finishPhoto(await session.addPhoto(photo(taskId)), { fix });
  await session.sync();
  assert.equal(server.tasks.get('t2')!.attachments.length, 1);
  assert.deepEqual(session.getState().items.map((i) => [i.taskId, i.state]), [['t1', 'waiting']]);
});

test('a refused photo is kept as failed until the user retries or discards it', async (t) => {
  const { server, session } = await setup('t1');
  t.after(session.close);
  server.failBefore = () => new ApiError('NOT_FOUND', 'Task t1 not found', 404);
  const id = await session.addPhoto(photo('t1'));
  await session.finishPhoto(id, { fix });
  await session.sync();
  const [item] = session.getState().items;
  assert.equal(item?.state, 'failed');
  assert.equal(item?.error, 'Task t1 not found');

  server.failBefore = () => null;
  await session.retry(id);
  await session.sync();
  assert.equal(server.uploads.length, 1);
});

test('an expired session keeps the queue for the next login', async (t) => {
  const { server, open, session } = await setup('t1');
  server.failBefore = () => new ApiError('UNAUTHORIZED', 'expired', 401);
  await session.finishPhoto(await session.addPhoto(photo('t1')), { fix });
  await session.sync();
  assert.equal(session.getState().items[0]?.state, 'waiting');
  session.close();

  server.failBefore = () => null;
  const next = await open();
  t.after(next.close);
  await next.sync();
  assert.equal(server.uploads.length, 1);
});

test('our own photo raising the version does not make queued status changes conflict', async (t) => {
  const { server, session } = await setup('t1');
  t.after(session.close);
  const { data: task } = await session.loadTask('t1');
  server.failBefore = offline;
  await session.finishPhoto(await session.addPhoto(photo('t1')), { fix });
  assert.equal(await session.updateStatus(task, statuses('in_progress')), null);
  await session.finishPhoto(await session.addPhoto(photo('t1')), { fix });
  await session.updateStatus(task, statuses('completed'));
  assert.equal(withPendingStatus(task, session.getState().items).status, 'completed');

  server.failBefore = () => null;
  await session.sync();
  assert.deepEqual(session.getState().items, []);
  assert.equal(server.tasks.get('t1')!.status, 'completed');
  assert.equal(server.tasks.get('t1')!.attachments.length, 2);
});

test("someone else's change is a conflict, and retry applies ours to the latest version", async (t) => {
  const { server, session } = await setup('t1');
  t.after(session.close);
  const { data: task } = await session.loadTask('t1');
  server.failBefore = offline;
  await session.updateStatus(task, statuses('in_progress'));
  server.tasks.set('t1', { ...server.tasks.get('t1')!, priority: 'critical', version: 2 });

  server.failBefore = () => null;
  const seen: Task[] = [];
  session.onTask((received) => seen.push(received));
  await session.sync();
  const [item] = session.getState().items;
  assert.equal(item?.state, 'failed');
  assert.equal(seen.at(-1)?.priority, 'critical', 'the user sees the latest version');
  assert.equal(server.tasks.get('t1')!.status, 'pending', 'nothing was overwritten');

  await session.retry(item!.id);
  await session.sync();
  assert.equal(server.tasks.get('t1')!.status, 'in_progress');
  assert.equal(server.tasks.get('t1')!.priority, 'critical');
});

test('tasks and statistics stay available offline after a restart', async (t) => {
  const { server, open, session } = await setup('t1', 't2');
  await session.loadTasks();
  session.close();
  server.failBefore = offline;

  const reopened = await open();
  t.after(reopened.close);
  const tasks = await reopened.loadTasks();
  assert.deepEqual(tasks.data.map((x) => x.id), ['t1', 't2']);
  assert.ok(tasks.cachedAt);
  assert.equal((await reopened.loadTask('t2')).data.id, 't2');
  assert.equal((await reopened.loadStats()).data.total, 2);
});
