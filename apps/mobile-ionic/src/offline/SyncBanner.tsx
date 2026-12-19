import { IonButton, IonSpinner } from '@ionic/react';
import { formatDateTime } from '../utils/format';
import { useOffline, useSyncState } from './OfflineContext';

/** Tells the user that they see saved data and what still has to be sent. Hidden when neither applies. */
export function SyncBanner({ cachedAt, onRefresh }: { cachedAt?: string | null; onRefresh: () => unknown }) {
  const session = useOffline();
  const { items, syncing } = useSyncState();
  const failed = items.filter((i) => i.state === 'failed').length;
  const waiting = items.length - failed;
  if (!cachedAt && items.length === 0) return null;

  return (
    <div className="sync-banner" role="status">
      <div>
        {cachedAt && <div>Offline. Last updated {formatDateTime(cachedAt)}</div>}
        {waiting > 0 && <div>{waiting === 1 ? '1 change' : `${waiting} changes`} waiting to sync</div>}
        {failed > 0 && <div>{failed === 1 ? '1 change' : `${failed} changes`} could not be sent. Open the task to fix it.</div>}
      </div>
      <IonButton
        size="small"
        fill="outline"
        disabled={syncing}
        onClick={() => {
          void session.sync();
          void onRefresh();
        }}
      >
        {syncing ? <IonSpinner name="dots" /> : 'Sync now'}
      </IonButton>
    </div>
  );
}
