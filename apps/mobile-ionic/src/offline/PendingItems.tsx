import { describePhotoLocation, formatCoordinates, STATUS_LABEL } from '@fieldops/business-logic';
import type { OutboxItem, PhotoItem } from '@fieldops/offline-sync';
import type { Task } from '@fieldops/shared-types';
import { IonBadge, IonButton, useIonAlert } from '@ionic/react';
import { useEffect, useState } from 'react';
import { formatDateTime } from '../utils/format';
import { useOffline } from './OfflineContext';

const STATE_LABEL = { preparing: 'Getting location…', waiting: 'Waiting to sync', failed: 'Not sent' } as const;

/** Shown in the photo grid next to the photos that are already on the server. */
export function PendingPhoto({ item, task }: { item: PhotoItem; task: Task }) {
  const session = useOffline();
  const [src, setSrc] = useState<string>();

  // item.file changes once the photo has been stamped.
  useEffect(() => {
    let current = true;
    void session.readPhoto(item).then((base64) => {
      if (current && base64) setSrc(`data:${item.mimeType};base64,${base64}`);
    });
    return () => {
      current = false;
    };
  }, [session, item.id, item.file]);

  return (
    <figure>
      {src ? <img src={src} alt="Task photo, not sent yet" /> : <div className="img-placeholder" aria-busy="true" />}
      <figcaption>
        <IonBadge color={item.state === 'failed' ? 'danger' : 'warning'}>{STATE_LABEL[item.state]}</IonBadge>
        <br />
        {formatDateTime(item.capturedAt)}
        {item.state !== 'preparing' && (
          <>
            <br />
            {item.fix && (
              <>
                {formatCoordinates(item.fix)}
                <br />
              </>
            )}
            {describePhotoLocation(
              { capturedAt: item.capturedAt, location: item.fix, locationAt: item.fix?.at },
              task.location,
            )}
          </>
        )}
        {item.state === 'failed' && <FailedActions item={item} />}
      </figcaption>
    </figure>
  );
}

/** Status changes the server refused. Nothing is dropped silently: the user decides. */
export function FailedStatusChanges({ items }: { items: readonly OutboxItem[] }) {
  return items.map(
    (item) =>
      item.type === 'status' &&
      item.state === 'failed' && (
        <div key={item.id} className="failed-change">
          <strong>Not sent: {STATUS_LABEL[item.status]}</strong>
          <FailedActions item={item} />
        </div>
      ),
  );
}

function FailedActions({ item }: { item: OutboxItem }) {
  const session = useOffline();
  const [presentAlert] = useIonAlert();

  function confirmDiscard() {
    void presentAlert({
      header: item.type === 'photo' ? 'Delete this photo?' : 'Discard this change?',
      message: 'It has not been sent and cannot be recovered.',
      buttons: ['Cancel', { text: 'Delete', role: 'destructive', handler: () => void session.discard(item.id) }],
    });
  }

  return (
    <div>
      <div>{item.error}</div>
      <IonButton size="small" fill="outline" onClick={() => void session.retry(item.id)}>
        Retry
      </IonButton>
      <IonButton size="small" fill="clear" color="danger" onClick={confirmDiscard}>
        Discard
      </IonButton>
    </div>
  );
}
