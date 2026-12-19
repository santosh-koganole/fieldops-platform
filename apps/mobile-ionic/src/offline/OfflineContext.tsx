import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { openOfflineSession, type OfflineSession } from '@fieldops/offline-sync';
import { IonSpinner } from '@ionic/react';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useCurrentUser } from '../auth/AuthContext';
import { api } from '../services/api';
import { filesystemStore } from '../services/offlineStore';

const OfflineContext = createContext<OfflineSession | null>(null);

/** Opens the signed-in user's saved tasks and queue, and sends the queue whenever that may work again. */
export function OfflineProvider({ children }: { children: ReactNode }) {
  const userId = useCurrentUser().id;
  const [session, setSession] = useState<OfflineSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    let opened: OfflineSession | undefined;

    openOfflineSession({ store: filesystemStore, api, userId, newId: () => crypto.randomUUID() }).then(
      (next) => {
        if (closed) return next.close();
        opened = next;
        setSession(next);
        void next.sync();
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );

    const sync = () => void opened?.sync();
    const listeners = [
      Network.addListener('networkStatusChange', ({ connected }) => connected && sync()),
      App.addListener('resume', sync),
    ];
    return () => {
      closed = true;
      opened?.close();
      setSession(null);
      listeners.forEach((l) => void l.then((handle) => handle.remove()));
    };
  }, [userId]);

  if (!session) {
    return (
      <div className="center-screen">{error ? <p>Could not open the saved data: {error}</p> : <IonSpinner />}</div>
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

/** Refreshes a page when the network returns and after a queued change reached the server. */
export function useReloadOnSync(reload: () => unknown): void {
  const session = useOffline();
  useEffect(() => {
    const unsubscribe = session.onTask(() => void reload());
    const listener = Network.addListener('networkStatusChange', ({ connected }) => {
      if (connected) void reload();
    });
    return () => {
      unsubscribe();
      void listener.then((handle) => handle.remove());
    };
  }, [session, reload]);
}
