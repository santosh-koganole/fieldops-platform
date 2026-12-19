import type { OfflineStore } from '@fieldops/offline-sync';
import { Directory, File, Paths } from 'expo-file-system';

const root = Paths.document;

/**
 * Adapter: the shared OfflineStore port implemented with expo-file-system (the Ionic app uses Capacitor Filesystem).
 * Paths.document is the app's private storage; unlike the cache folder, the system never clears it.
 */
export const fileSystemStore: OfflineStore = {
  async read(path) {
    const file = new File(root, path);
    return file.exists ? file.text() : null;
  },
  async write(path, text) {
    const file = new File(root, path);
    file.create({ intermediates: true, overwrite: true });
    await file.write(text);
  },
  async remove(path) {
    const file = new File(root, path);
    if (file.exists) file.delete();
  },
  async list(folder) {
    const directory = new Directory(root, folder);
    return directory.exists ? directory.list().map((entry) => entry.name) : [];
  },
};
