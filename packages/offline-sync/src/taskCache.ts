import type { Task } from '@fieldops/shared-types';
import { createLock, userFolder, type OfflineStore } from './offlineStore';

interface CachedTasks {
  /** When the full list was last loaded from the server. */
  savedAt: string;
  items: Task[];
}

export type TaskCache = Awaited<ReturnType<typeof openTaskCache>>;

/** The tasks as last seen on the server, so they can be opened without a network. */
export async function openTaskCache(store: OfflineStore, userId: string) {
  const path = `${userFolder('cache', userId)}/tasks.json`;
  const exclusive = createLock();
  let cached = await load();

  async function load(): Promise<CachedTasks | null> {
    try {
      const text = await store.read(path);
      return text ? (JSON.parse(text) as CachedTasks) : null;
    } catch {
      return null; // Unreadable: it is only a copy, the next load replaces it.
    }
  }

  /** A slow list response must not overwrite a newer task that arrived meanwhile. */
  const newest = (task: Task) => {
    const known = cached?.items.find((t) => t.id === task.id);
    return known && known.version > task.version ? known : task;
  };

  function save(next: CachedTasks): Promise<void> {
    cached = next;
    // A full disk must not break online use: the cache is only a copy.
    return exclusive(() => store.write(path, JSON.stringify(next))).catch(() => {});
  }

  return {
    getAll: () => cached,
    get: (id: string) => cached?.items.find((t) => t.id === id),
    replaceAll: (items: Task[]) => save({ savedAt: new Date().toISOString(), items: items.map(newest) }),
    put(task: Task): Promise<void> {
      if (!cached) return save({ savedAt: new Date().toISOString(), items: [task] });
      const exists = cached.items.some((t) => t.id === task.id);
      const items = exists ? cached.items.map((t) => (t.id === task.id ? newest(task) : t)) : [...cached.items, task];
      return save({ ...cached, items });
    },
  };
}
