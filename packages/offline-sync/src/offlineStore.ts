/**
 * Port: where offline data is kept. Each app supplies an adapter (Capacitor Filesystem, expo-file-system),
 * the same idea as TokenStore. Paths look like "outbox/u-1/<id>.json"; every file holds text.
 */
export interface OfflineStore {
  /** null if the file does not exist. */
  read(path: string): Promise<string | null>;
  /** Creates missing folders and replaces an existing file. */
  write(path: string, text: string): Promise<void>;
  /** Does nothing if the file does not exist. */
  remove(path: string): Promise<void>;
  /** File names in a folder; empty if the folder does not exist. */
  list(folder: string): Promise<string[]>;
}

/** User ids become folder names, so keep only safe characters. */
export function userFolder(root: string, userId: string): string {
  return `${root}/${userId.replace(/[^\w-]/g, '_')}`;
}

/** Runs async functions one after another, so two writes to the same data can't overlap. */
export function createLock() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const result = last.then(fn);
    last = result.catch(() => {});
    return result;
  };
}
