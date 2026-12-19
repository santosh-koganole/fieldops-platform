import { openOfflineSession, type OfflineSession } from '@fieldops/offline-sync';
import { randomUUID } from 'expo-crypto';
import { addNetworkStateListener } from 'expo-network';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';
import { useCurrentUser } from '../auth/AuthContext';
import { api } from '../services/api';
import { fileSystemStore } from '../services/offlineStore';

const OfflineContext = createContext<OfflineSession | null>(null);

/** Same design as the Ionic app's OfflineProvider; only the store, network and app-state calls differ. */
export function OfflineProvider({ children }: { children: ReactNode }) {
  const userId = useCurrentUser().id;
  const [session, setSession] = useState<OfflineSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    let opened: OfflineSession | undefined;

    openOfflineSession({ store: fileSystemStore, api, userId, newId: randomUUID }).then(
      (next) => {
        if (closed) return next.close();
        opened = next;
        setSession(next);
        void next.sync();
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );

    const network = addNetworkStateListener(({ isConnected }) => isConnected && void opened?.sync());
    const appState = AppState.addEventListener('change', (state) => state === 'active' && void opened?.sync());
    return () => {
      closed = true;
      opened?.close();
      setSession(null);
      network.remove();
      appState.remove();
    };
  }, [userId]);

  if (!session) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {error ? <Text>Could not open the saved data: {error}</Text> : <ActivityIndicator size="large" />}
      </View>
    );
  }
  return <OfflineContext.Provider value={session}>{children}</OfflineContext.Provider>;
}

export function useOffline(): OfflineSession {
  const session = useContext(OfflineContext);
  if (!session) throw new Error('useOffline must be used inside <OfflineProvider>');
  return session;
}

/** The queue and whether it is being sent right now. Re-renders on change. */
export function useSyncState() {
  const session = useOffline();
  return useSyncExternalStore(session.subscribe, session.getState);
}

/** Refreshes a screen when the network returns and after a queued change reached the server. */
export function useReloadOnSync(reload: () => unknown): void {
  const session = useOffline();
  useEffect(() => {
    const unsubscribe = session.onTask(() => void reload());
    const network = addNetworkStateListener(({ isConnected }) => {
      if (isConnected) void reload();
    });
    return () => {
      unsubscribe();
      network.remove();
    };
  }, [session, reload]);
}
