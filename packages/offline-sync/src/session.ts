import { toApiError, type FieldOpsClient } from '@fieldops/api-client';
import { computeDashboardStats } from '@fieldops/business-logic';
import type { DashboardStats, Task, TaskStatus } from '@fieldops/shared-types';
import type { OfflineStore } from './offlineStore';
import { openOutbox, type LocationFix, type NewPhoto, type OutboxItem } from './outbox';
import { createSyncEngine } from './syncEngine';
import { openTaskCache } from './taskCache';

export interface OfflineApi {
  tasks: Pick<FieldOpsClient['tasks'], 'list' | 'get' | 'updateStatus' | 'addAttachment'>;
  dashboard: Pick<FieldOpsClient['dashboard'], 'stats'>;
}

interface OfflineSessionOptions {
  store: OfflineStore;
  api: OfflineApi;
  userId: string;
  /** Returns a UUID. React Native has no built-in crypto.randomUUID(). */
  newId(): string;
}

/** `cachedAt` is null when the data came from the server, otherwise when it was last loaded. */
export interface Loaded<T> {
  data: T;
  cachedAt: string | null;
}

export interface SyncState {
  items: readonly OutboxItem[];
  syncing: boolean;
}

export type OfflineSession = Awaited<ReturnType<typeof openOfflineSession>>;

/** The task as the user expects to see it: the server's copy plus their own status change that is still queued. */
export function withPendingStatus(task: Task, items: readonly OutboxItem[]): Task {
  const last = items.filter((i) => i.type === 'status' && i.taskId === task.id && i.state !== 'failed').at(-1);
  return last?.type === 'status' ? { ...task, status: last.status } : task;
}

/** Everything the screens need to work with or without a network, for one signed-in user. */
export async function openOfflineSession({ store, api, userId, newId }: OfflineSessionOptions) {
  const [outbox, cache] = await Promise.all([openOutbox(store, userId), openTaskCache(store, userId)]);

  const taskListeners = new Set<(task: Task) => void>();
  const stateListeners = new Set<() => void>();
  let state: SyncState = { items: outbox.getItems(), syncing: false };

  function setState(changes: Partial<SyncState>) {
    state = { ...state, ...changes };
    stateListeners.forEach((listener) => listener());
  }
  outbox.subscribe(() => setState({ items: outbox.getItems() }));

  function receiveTask(task: Task) {
    void cache.put(task);
    taskListeners.forEach((listener) => listener(task));
  }

  const engine = createSyncEngine({
    outbox,
    tasks: api.tasks,
    onTask: receiveTask,
    onSyncingChange: (syncing) => setState({ syncing }),
  });

  /** Server first. Only when it can't be reached, use the saved copy; other errors are real answers. */
  async function load<T>(fromServer: () => Promise<T>, fromCache: () => T | undefined): Promise<Loaded<T>> {
    try {
      return { data: await fromServer(), cachedAt: null };
    } catch (e) {
      const data = toApiError(e).isNetworkError ? fromCache() : undefined;
      if (data === undefined) throw e;
      return { data, cachedAt: cache.getAll()!.savedAt };
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      stateListeners.add(listener);
      return () => void stateListeners.delete(listener);
    },
    /** Called with the server's copy of a task after a queued change was sent. */
    onTask(listener: (task: Task) => void) {
      taskListeners.add(listener);
      return () => void taskListeners.delete(listener);
    },

    loadTasks: (): Promise<Loaded<Task[]>> =>
      load(
        async () => {
          const { items } = await api.tasks.list();
          await cache.replaceAll(items);
          return items;
        },
        () => cache.getAll()?.items,
      ),
    loadTask: (id: string): Promise<Loaded<Task>> =>
      load(
        async () => {
          const task = await api.tasks.get(id);
          await cache.put(task);
          return task;
        },
        () => cache.get(id),
      ),
    loadStats: (): Promise<Loaded<DashboardStats>> =>
      load(
        () => api.dashboard.stats(),
        () => {
          const saved = cache.getAll();
          return saved ? computeDashboardStats(saved.items) : undefined;
        },
      ),

    async addPhoto(photo: Omit<NewPhoto, 'id'>): Promise<string> {
      const id = newId();
      await outbox.addPhoto({ ...photo, id });
      return id;
    },
    async finishPhoto(id: string, result: { stampedBase64?: string; fix: LocationFix | null }): Promise<void> {
      await outbox.finishPhoto(id, result);
      void engine.sync();
    },
    readPhoto: outbox.readPhoto,

    /** Sends the change now, or queues it if the server can't be reached. Returns null when it was queued. */
    async updateStatus(task: Task, status: TaskStatus): Promise<Task | null> {
      // Earlier changes to this task are still queued: this one has to wait its turn.
      if (!outbox.getItems().some((i) => i.taskId === task.id)) {
        try {
          const updated = await api.tasks.updateStatus(task.id, { status, version: task.version });
          receiveTask(updated);
          return updated;
        } catch (e) {
          if (!toApiError(e).isNetworkError) throw e;
        }
      }
      await outbox.addStatus({ id: newId(), taskId: task.id, status, version: task.version });
      void engine.sync();
      return null;
    },

    sync: engine.sync,
    async retry(id: string): Promise<void> {
      await outbox.update(id, { state: 'waiting', error: null });
      void engine.sync();
    },
    async discard(id: string): Promise<void> {
      await outbox.remove(id);
      void engine.sync(); // it may have been holding up later changes to the same task
    },

    /** Call on sign-out. Queued items stay on the device for this user's next login. */
    close: engine.stop,
  };
}
