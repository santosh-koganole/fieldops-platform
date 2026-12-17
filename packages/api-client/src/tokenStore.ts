/**
 * Port: each platform supplies an implementation
 * (Capacitor Preferences, AsyncStorage/SecureStore, Electron safeStorage via IPC).
 */
export interface TokenStore {
  getToken(): Promise<string | null>;
  setToken(token: string | null): Promise<void>;
}

/** For tests, or for platforms that don't persist tokens. */
export function createMemoryTokenStore(initial: string | null = null): TokenStore {
  let token = initial;
  return {
    async getToken() {
      return token;
    },
    async setToken(next) {
      token = next;
    },
  };
}