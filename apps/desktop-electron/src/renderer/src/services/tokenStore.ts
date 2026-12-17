import type { TokenStore } from '@fieldops/api-client';

let cached: string | null | undefined; // undefined = not read yet

/**
 * Adapter: implements the shared TokenStore port over IPC.
 * The main process stores the token encrypted with safeStorage (DPAPI on Windows, Keychain on macOS).
 * The renderer never touches the file system and never sees the encryption key.
 */
export const ipcTokenStore: TokenStore = {
  async getToken() {
    if (cached === undefined) cached = await window.fieldops.getToken();
    return cached;
  },
  async setToken(token) {
    cached = token;
    await window.fieldops.setToken(token);
  },
};
