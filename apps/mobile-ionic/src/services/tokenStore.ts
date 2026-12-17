import { Preferences } from '@capacitor/preferences';
import type { TokenStore } from '@fieldops/api-client';

const TOKEN_KEY = 'fieldops.token';
let cached: string | null | undefined; // undefined = not read yet

/**
 * Adapter: implements the shared TokenStore with Capacitor Preferences.
 * That is localStorage on web, SharedPreferences on Android, UserDefaults on iOS.
 * NOT encrypted: production would use Keychain/Keystore-backed secure storage.
 * Kept in memory so each HTTP request doesn't cross the native bridge.
 */
export const preferencesTokenStore: TokenStore = {
  async getToken() {
    if (cached === undefined) cached = (await Preferences.get({ key: TOKEN_KEY })).value;
    return cached;
  },
  async setToken(token) {
    cached = token;
    if (token) await Preferences.set({ key: TOKEN_KEY, value: token });
    else await Preferences.remove({ key: TOKEN_KEY });
  },
};