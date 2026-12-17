import type { User } from '@fieldops/shared-types';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler } from '../services/api';
import { ipcTokenStore } from '../services/tokenStore';

// The user profile is not secret, so localStorage is fine. The token is not stored here.
const USER_KEY = 'fieldops.user';

type AuthStatus = 'restoring' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [user, setUser] = useState<User | null>(null);

  const applyUser = useCallback((next: User | null) => {
    if (next) localStorage.setItem(USER_KEY, JSON.stringify(next));
    else localStorage.removeItem(USER_KEY);
    setUser(next);
    setStatus(next ? 'signedIn' : 'signedOut');
  }, []);

  const signOut = useCallback(async () => {
    await api.auth.logout();
    applyUser(null);
  }, [applyUser]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { user: signedIn } = await api.auth.login({ email, password });
      applyUser(signedIn);
    },
    [applyUser],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
  }, [signOut]);

  // Restore: cached user first (works offline), then check the token in the background.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await ipcTokenStore.getToken();
      const cached = localStorage.getItem(USER_KEY);
      if (cancelled) return;
      if (!token || !cached) {
        setStatus('signedOut');
        return;
      }
      setUser(JSON.parse(cached) as User);
      setStatus('signedIn');
      try {
        const fresh = await api.auth.me();
        if (!cancelled) applyUser(fresh);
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

export function useCurrentUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('No signed-in user');
  return user;
}
