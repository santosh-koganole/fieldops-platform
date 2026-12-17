import type { User } from '@fieldops/shared-types';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler } from '../services/api';
import { secureTokenStore } from '../services/tokenStore';

const USER_KEY = 'fieldops.user';

type AuthStatus = 'restoring' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Same design as the Ionic app's AuthContext; only the storage calls differ. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [user, setUser] = useState<User | null>(null);

  const applyUser = useCallback(async (next: User | null) => {
    if (next) await SecureStore.setItemAsync(USER_KEY, JSON.stringify(next));
    else await SecureStore.deleteItemAsync(USER_KEY);
    setUser(next);
    setStatus(next ? 'signedIn' : 'signedOut');
  }, []);

  const signOut = useCallback(async () => {
    await api.auth.logout();
    await applyUser(null);
  }, [applyUser]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { user: signedIn } = await api.auth.login({ email, password });
      await applyUser(signedIn);
    },
    [applyUser],
  );

  // Any 401 on an authenticated request (expired token) signs the user out.
  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
  }, [signOut]);

  // Restore the session: show the cached user immediately (works offline), then check the token in the background.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [token, cached] = await Promise.all([secureTokenStore.getToken(), SecureStore.getItemAsync(USER_KEY)]);
      if (cancelled) return;
      if (!token || !cached) {
        setStatus('signedOut');
        return;
      }
      setUser(JSON.parse(cached) as User);
      setStatus('signedIn');
      try {
        const fresh = await api.auth.me();
        if (!cancelled) await applyUser(fresh);
      } catch {
        // Offline: keep the cached user. A 401 is handled by the unauthorized handler.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyUser]);

  const value = useMemo(() => ({ status, user, signIn, signOut }), [status, user, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For screens that only render when signed in. */
export function useCurrentUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('No signed-in user');
  return user;
}
