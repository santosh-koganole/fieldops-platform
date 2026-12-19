import type { GeoPoint, TaskStatus, UploadAttachmentRequest } from '@fieldops/shared-types';
import { createLock, userFolder, type OfflineStore } from './offlineStore';

/** A GPS position and when it was measured. */
export interface LocationFix extends GeoPoint {
  accuracy: number | null;
  /** ISO-8601 */
  at: string;
}

interface OutboxItemBase {
  /** UUID. For photos it is also the attachment id on the server, which makes retries safe. */
  id: string;
  taskId: string;
  /** Position in the queue. A counter, because the phone's clock can jump backwards. */
  seq: number;
  /**
   * preparing: saved, still waiting for GPS and the stamp. waiting: ready to send.
   * failed: the server refused it, the user must retry or discard.
   */
  state: 'preparing' | 'waiting' | 'failed';
  error: string | null;
}

export interface PhotoItem extends OutboxItemBase {
  type: 'photo';
  mimeType: UploadAttachmentRequest['mimeType'];
  /** Which file holds the image. The stamped copy gets its own file, so the original is never half overwritten. */
  file: 'photo' | 'stamped';
  capturedAt: string;
  fix: LocationFix | null;
}

export interface StatusItem extends OutboxItemBase {
  type: 'status';
  status: TaskStatus;
  /** The task version the user was looking at. */
  version: number;
}

export type OutboxItem = PhotoItem | StatusItem;

export interface NewPhoto {
  id: string;
  taskId: string;
  mimeType: PhotoItem['mimeType'];
  dataBase64: string;
  capturedAt: string;
  /** Best position known right now; used if the app is closed before a fresh fix arrives. */
  fix: LocationFix | null;
}

export type Outbox = Awaited<ReturnType<typeof openOutbox>>;

/**
 * The queue of changes that still have to reach the server, kept in files so it survives a restart.
 * One folder per user: after a sign-out, the next user never sends someone else's work.
 *
 * Each item has a <id>.json record. Photos also have <id>.photo (and <id>.stamped), as base64 text.
 */
export async function openOutbox(store: OfflineStore, userId: string) {
  const folder = userFolder('outbox', userId);
  const path = (id: string, extension: string) => `${folder}/${id}.${extension}`;
  const exclusive = createLock();
  const listeners = new Set<() => void>();

  // Replaced, never mutated, so React can compare snapshots by reference.
  let items: readonly OutboxItem[] = await load();

  function publish(next: OutboxItem[]) {
    items = next.sort((a, b) => a.seq - b.seq);
    listeners.forEach((listener) => listener());
  }

  /** Two copies, written in turn: if the app dies during one write, the other copy is still complete. */
  async function writeRecord(item: OutboxItem) {
    const json = JSON.stringify(item);
    await store.write(path(item.id, 'bak'), json);
    await store.write(path(item.id, 'json'), json);
  }

  async function readRecord(id: string): Promise<OutboxItem | null> {
    for (const extension of ['json', 'bak']) {
      try {
        const text = await store.read(path(id, extension));
        if (text) return JSON.parse(text) as OutboxItem;
      } catch {
        // Incomplete copy: try the other one.
      }
    }
    return null;
  }

  async function load(): Promise<OutboxItem[]> {
    const names = await store.list(folder);
    const ids = new Set(names.filter((n) => /\.(json|bak)$/.test(n)).map((n) => n.replace(/\.\w+$/, '')));
    // A photo without a record is left over from an interrupted add or remove.
    for (const name of names) {
      if (!ids.has(name.replace(/\.\w+$/, ''))) await store.remove(`${folder}/${name}`);
    }
    const loaded: OutboxItem[] = [];
    for (const id of ids) {
      const item = await readRecord(id);
      if (!item) continue;
      // The app was closed while waiting for GPS. Send the photo with what was known when it was taken.
      loaded.push(item.state === 'preparing' ? { ...item, state: 'waiting' } : item);
    }
    return loaded.sort((a, b) => a.seq - b.seq);
  }

  const nextSeq = () => (items.at(-1)?.seq ?? 0) + 1;

  async function change(id: string, changes: Partial<PhotoItem> | Partial<StatusItem>) {
    const current = items.find((i) => i.id === id);
    if (!current) return; // discarded meanwhile
    const next = { ...current, ...changes } as OutboxItem;
    await writeRecord(next);
    publish(items.map((i) => (i.id === id ? next : i)));
  }

  return {
    getItems: () => items,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Saves the photo before anything else can go wrong. Call finishPhoto() to let it be sent. */
    addPhoto: ({ dataBase64, ...photo }: NewPhoto) =>
      exclusive(async () => {
        const item: PhotoItem = { ...photo, type: 'photo', file: 'photo', seq: nextSeq(), state: 'preparing', error: null };
        // Image first: a record always has its image.
        await store.write(path(item.id, 'photo'), dataBase64);
        await writeRecord(item);
        publish([...items, item]);
      }),

    /** Adds the final position and the stamped image (if stamping worked), and marks the photo ready. */
    finishPhoto: (id: string, { stampedBase64, fix }: { stampedBase64?: string; fix: LocationFix | null }) =>
      exclusive(async () => {
        if (!items.some((i) => i.id === id)) return;
        if (stampedBase64) await store.write(path(id, 'stamped'), stampedBase64);
        await change(id, { fix, state: 'waiting', ...(stampedBase64 ? { file: 'stamped' as const } : {}) });
      }),

    addStatus: (status: Pick<StatusItem, 'id' | 'taskId' | 'status' | 'version'>) =>
      exclusive(async () => {
        const item: StatusItem = { ...status, type: 'status', seq: nextSeq(), state: 'waiting', error: null };
        await writeRecord(item);
        publish([...items, item]);
      }),

    update: (id: string, changes: Partial<PhotoItem> | Partial<StatusItem>) => exclusive(() => change(id, changes)),

    /** Our own write moved the task from version - 1 to version: changes queued on top of it move along. */
    rebase: (taskId: string, version: number) =>
      exclusive(async () => {
        for (const item of items) {
          if (item.type === 'status' && item.taskId === taskId && item.version === version - 1) {
            await change(item.id, { version });
          }
        }
      }),

    readPhoto: (item: PhotoItem) => store.read(path(item.id, item.file)),

    remove: (id: string) =>
      exclusive(async () => {
        // The record last of the two copies, and images after it: an interrupted remove is at worst sent again.
        for (const extension of ['bak', 'json', 'photo', 'stamped']) await store.remove(path(id, extension));
        publish(items.filter((i) => i.id !== id));
      }),
  };
}
