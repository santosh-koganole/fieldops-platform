import type { TokenStore } from '@fieldops/api-client';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'fieldops.token';
let cached: string | null | undefined; // undefined = not read yet

/**
 * Adapter: the shared TokenStore port implemented with expo-secure-store.
 * Android: value encrypted with a key held in the Android Keystore. iOS: stored in the Keychain.
 * Compare: Ionic used Capacitor Preferences (plain), Electron uses safeStorage (DPAPI on Windows).
 * Kept in memory so each HTTP request doesn't cross into native code.
 */
export const secureTokenStore: TokenStore = {
  async getToken() {
    if (cached === undefined) cached = await SecureStore.getItemAsync(TOKEN_KEY);
    return cached;
  },
  async setToken(token) {
    cached = token;
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};
