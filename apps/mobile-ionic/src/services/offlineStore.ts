import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { OfflineStore } from '@fieldops/offline-sync';

/** Missing is normal here; anything else (disk full, no access) must be reported. */
function ignoreMissing(e: unknown): void {
  const { code, message } = e as { code?: string; message?: string };
  if (code !== 'OS-PLUG-FILE-0008' && !/does not exist/i.test(message ?? '')) throw e;
}

const directory = Directory.Data;

/**
 * Adapter: the shared OfflineStore port implemented with Capacitor Filesystem.
 * Directory.Data is the app's private storage: other apps can't read it, and unlike the cache folder
 * the system never clears it to free space. On web, the plugin keeps the files in IndexedDB.
 */
export const filesystemStore: OfflineStore = {
  async read(path) {
    try {
      // With an encoding, data is always a string.
      return (await Filesystem.readFile({ path, directory, encoding: Encoding.UTF8 })).data as string;
    } catch (e) {
      ignoreMissing(e);
      return null;
    }
  },
  async write(path, data) {
    await Filesystem.writeFile({ path, directory, data, encoding: Encoding.UTF8, recursive: true });
  },
  async remove(path) {
    await Filesystem.deleteFile({ path, directory }).catch(ignoreMissing);
  },
  async list(path) {
    try {
      return (await Filesystem.readdir({ path, directory })).files.map((f) => f.name);
    } catch (e) {
      ignoreMissing(e);
      return [];
    }
  },
};
