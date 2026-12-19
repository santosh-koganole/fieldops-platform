import { toApiError, type ApiError, type FieldOpsClient } from '@fieldops/api-client';
import type { Task } from '@fieldops/shared-types';
import type { Outbox, OutboxItem } from './outbox';

const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 5 * 60_000;

interface SyncEngineOptions {
  outbox: Outbox;
  tasks: Pick<FieldOpsClient['tasks'], 'updateStatus' | 'addAttachment'>;
  /** The server's latest copy of a task. */
  onTask(task: Task): void;
  onSyncingChange(syncing: boolean): void;
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;

/** No answer, or a problem on the server's side: the same request may work later. */
function isTemporary(error: ApiError): boolean {
  return error.isNetworkError || error.status === null || error.status >= 500 || error.status === 408 || error.status === 429;
}

/**
 * Sends the outbox to the server, oldest first. Changes to one task keep their order;
 * a task that is stuck does not hold up the others.
 */
export function createSyncEngine({ outbox, tasks, onTask, onSyncingChange }: SyncEngineOptions) {
  let running: Promise<void> | null = null;
  let runAgain = false;
  let stopped = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function send(item: OutboxItem): Promise<Task | null> {
    if (item.type === 'status') {
      return tasks.updateStatus(item.taskId, { status: item.status, version: item.version });
    }
    const dataBase64 = await outbox.readPhoto(item);
    if (!dataBase64) return null;
    const { id, mimeType, capturedAt, fix } = item;
    return tasks.addAttachment(item.taskId, {
      id,
      mimeType,
      dataBase64,
      capturedAt,
      location: fix && { latitude: fix.latitude, longitude: fix.longitude },
      accuracy: fix?.accuracy ?? null,
      locationAt: fix?.at ?? null,
    });
  }

  async function handleError(item: OutboxItem, error: ApiError): Promise<'stop' | 'retryTask' | 'blocked'> {
    // The session expired. The item stays queued and is sent after the next login.
    if (error.status === 401) return 'stop';
    if (isTemporary(error)) return 'retryTask';
    if (error.conflict) {
      const { serverTask } = error.conflict;
      onTask(serverTask);
      // Don't decide for the user. If they press Retry, the change applies to the version they can now see.
      await outbox.update(item.id, {
        state: 'failed',
        error: 'Someone else changed this task. Check it, then retry or discard.',
        version: serverTask.version,
      });
    } else {
      await outbox.update(item.id, { state: 'failed', error: error.message });
    }
    return 'blocked';
  }

  async function run(): Promise<void> {
    const blockedTasks = new Set<string>();
    let retryLater = false;

    // Looks at the queue again each time, so items added during a run are included.
    for (;;) {
      const item = outbox.getItems().find((i) => !blockedTasks.has(i.taskId));
      if (!item || stopped) break;
      if (item.state !== 'waiting') {
        blockedTasks.add(item.taskId);
        continue;
      }
      try {
        const task = await send(item);
        if (!task) {
          await outbox.update(item.id, { state: 'failed', error: 'The photo file is missing on this device.' });
          continue;
        }
        attempt = 0;
        await outbox.rebase(task.id, task.version);
        await outbox.remove(item.id);
        onTask(task);
      } catch (e) {
        const error = toApiError(e);
        const next = await handleError(item, error);
        if (next === 'stop') return;
        blockedTasks.add(item.taskId);
        if (next === 'retryTask') {
          retryLater = true;
          if (error.isNetworkError) break; // the other items would fail too
        }
      }
    }

    if (retryLater && !stopped) {
      const delay = Math.min(FIRST_RETRY_MS * 2 ** attempt, MAX_RETRY_MS);
      attempt += 1;
      timer = setTimeout(() => void start(), delay);
    }
  }

  function start(): Promise<void> {
    if (stopped) return Promise.resolve();
    if (running) {
      runAgain = true;
      return running;
    }
    clearTimeout(timer);
    running = (async () => {
      onSyncingChange(true);
      try {
        do {
          runAgain = false;
          clearTimeout(timer);
          await run();
        } while (runAgain && !stopped);
      } catch {
        // Only a storage failure gets here. Nothing was removed, so the next trigger tries again.
      } finally {
        running = null;
        onSyncingChange(false);
      }
    })();
    return running;
  }

  return {
    /** Call when something suggests sending may work now: network back, app resumed, new item, "Sync now". */
    sync(): Promise<void> {
      attempt = 0;
      return start();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
