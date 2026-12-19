import { toApiError } from '@fieldops/api-client';
import {
  ALLOWED_TRANSITIONS,
  describePhotoLocation,
  formatCoordinates,
  formatDistance,
  hasStatusPermission,
  haversineKm,
  isOverdue,
  isTerminalStatus,
  STATUS_LABEL,
} from '@fieldops/business-logic';
import { withPendingStatus, type PhotoItem } from '@fieldops/offline-sync';
import type { Task, User } from '@fieldops/shared-types';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonAlert,
  useIonToast,
} from '@ionic/react';
import { cameraOutline, navigateOutline } from 'ionicons/icons';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useCurrentUser } from '../auth/AuthContext';
import { PriorityBadge, STATUS_COLOR, StatusBadge } from '../components/badges';
import { ErrorState } from '../components/ErrorState';
import { RemoteImage } from '../components/RemoteImage';
import { config } from '../config';
import { useApi } from '../hooks/useApi';
import { useLiveLocation } from '../hooks/useLiveLocation';
import { useOffline, useReloadOnSync, useSyncState } from '../offline/OfflineContext';
import { FailedStatusChanges, PendingPhoto } from '../offline/PendingItems';
import { SyncBanner } from '../offline/SyncBanner';
import { api } from '../services/api';
import { capturePhoto, getLastFix, getPhotoLocation, toJpeg } from '../services/device';
import { stampPhoto } from '../services/photoStamp';
import { formatDateTime } from '../utils/format';

export default function TaskDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const user = useCurrentUser();
  const offline = useOffline();
  const { data, error, loading, reload, setData } = useApi(() => offline.loadTask(id), [offline, id]);
  useReloadOnSync(reload);
  const { items } = useSyncState();
  const queued = useMemo(() => items.filter((i) => i.taskId === id), [items, id]);
  const pendingPhotos = queued.filter((i): i is PhotoItem => i.type === 'photo');
  // The server's copy plus the user's own status change that is still queued.
  const task = data && withPendingStatus(data.data, queued);
  const { data: users } = useApi(
    () => (user.role === 'manager' ? api.users.list() : Promise.resolve<User[]>([])),
    [user.role],
  );
  const [saving, setSaving] = useState(false);
  const [expandedPhoto, setExpandedPhoto] = useState<string | null>(null);
  const [presentToast] = useIonToast();
  const [presentAlert] = useIonAlert();
  const me = useLiveLocation();

  const technicians = useMemo(() => (users ?? []).filter((u) => u.role === 'technician'), [users]);

  // Shared rules decide which buttons appear. The server enforces the same rules.
  const nextStatuses = task ? ALLOWED_TRANSITIONS[task.status].filter((to) => hasStatusPermission(user, task, to)) : [];

  function assigneeLabel(t: Task): string {
    if (!t.assigneeId) return 'Unassigned';
    if (t.assigneeId === user.id) return 'You';
    return users?.find((u) => u.id === t.assigneeId)?.name ?? t.assigneeId;
  }

  /** The action returns null when the change was queued because the server can't be reached. */
  async function mutate(action: () => Promise<Task | null>, successMessage: string) {
    setSaving(true);
    try {
      const updated = await action();
      if (updated) setData({ data: updated, cachedAt: null });
      void presentToast({
        message: updated ? successMessage : 'Saved on this phone. It will sync when you are online.',
        duration: updated ? 1500 : 2500,
      });
    } catch (e) {
      const err = toApiError(e);
      if (err.conflict) {
        // Optimistic concurrency: show the server's version and let the user decide again.
        setData({ data: err.conflict.serverTask, cachedAt: null });
        void presentAlert({
          header: 'Task was updated',
          message: 'Someone else changed this task. You are now seeing the latest version. Please try again.',
          buttons: ['OK'],
        });
      } else {
        void presentToast({ message: err.message, duration: 2500, color: 'danger' });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleTakePhoto(t: Task) {
    const showError = (e: unknown) =>
      void presentToast({ message: e instanceof Error ? e.message : String(e), duration: 2500, color: 'danger' });

    try {
      const photo = await capturePhoto();
      if (!photo) return; // user cancelled

      // Save first. From here on, no network, no GPS or a closed app can't lose the photo.
      const capturedAt = new Date();
      const photoId = await offline.addPhoto({
        taskId: t.id,
        ...toJpeg(photo),
        capturedAt: capturedAt.toISOString(),
        fix: getLastFix(),
      });

      // Then add proof of work: the position now, not where the phone is when it syncs.
      const fix = await getPhotoLocation();
      let stampedBase64: string | undefined;
      try {
        await stampPhoto(photo, capturedAt, fix);
        stampedBase64 = toJpeg(photo).dataBase64;
      } catch {
        // Send the plain photo: the position is still stored with it.
      }
      await offline.finishPhoto(photoId, { stampedBase64, fix });
    } catch (e) {
      showError(e);
    }
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tasks" />
          </IonButtons>
          <IonTitle>Task</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <div className="page-max">
          <SyncBanner cachedAt={data?.cachedAt} onRefresh={reload} />
        </div>
        {error && <ErrorState error={error} onRetry={reload} />}
        {loading && !task && (
          <div className="ion-text-center">
            <IonSpinner />
          </div>
        )}

        {task && (
          <div className="page-max">
            <h1>{task.title}</h1>
            <div className="badge-row">
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {isOverdue(task) && <IonBadge color="danger">Overdue</IonBadge>}
            </div>
            <p>{task.description}</p>

            <IonList inset>
              <IonItem>
                <IonLabel>
                  <p>Address</p>
                  <h3>{task.location.address}</h3>
                  {me && <p>{formatDistance(haversineKm(me, task.location))} from you</p>}
                </IonLabel>
                {/* Hands off to the Google Maps app (or browser) for turn-by-turn directions. */}
                <IonButton
                  slot="end"
                  fill="outline"
                  href={`https://www.google.com/maps/dir/?api=1&destination=${task.location.latitude},${task.location.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <IonIcon slot="start" icon={navigateOutline} />
                  Navigate
                </IonButton>
              </IonItem>
              <IonItem>
                <IonLabel>
                  <p>Due</p>
                  <h3>{formatDateTime(task.dueDate)}</h3>
                </IonLabel>
              </IonItem>
              <IonItem>
                <IonLabel>
                  <p>Assignee</p>
                  <h3>{assigneeLabel(task)}</h3>
                </IonLabel>
              </IonItem>
              <IonItem>
                <IonLabel>
                  <p>Version</p>
                  <h3>
                    v{task.version} · updated {formatDateTime(task.updatedAt)}
                  </h3>
                </IonLabel>
              </IonItem>
            </IonList>

            <FailedStatusChanges items={queued} />
            {nextStatuses.length > 0 && (
              <>
                <h3>Update status</h3>
                {nextStatuses.map((to) => (
                  <IonButton
                    key={to}
                    color={STATUS_COLOR[to]}
                    disabled={saving}
                    onClick={() =>
                      void mutate(
                        () => offline.updateStatus(task, to),
                        `Marked as ${STATUS_LABEL[to]}`,
                      )
                    }
                  >
                    {STATUS_LABEL[to]}
                  </IonButton>
                ))}
              </>
            )}

            {user.role === 'manager' && !isTerminalStatus(task.status) && (
              <IonList inset>
                <IonItem>
                  <IonSelect
                    label="Assign to"
                    interface="popover"
                    disabled={saving}
                    value={task.assigneeId ?? ''}
                    onIonChange={(e) => {
                      const assigneeId = (e.detail.value as string) || null;
                      void mutate(
                        () => api.tasks.assign(task.id, { assigneeId, version: task.version }),
                        assigneeId ? 'Task reassigned' : 'Task unassigned',
                      );
                    }}
                  >
                    <IonSelectOption value="">Unassigned</IonSelectOption>
                    {technicians.map((t) => (
                      <IonSelectOption key={t.id} value={t.id}>
                        {t.name}
                      </IonSelectOption>
                    ))}
                  </IonSelect>
                </IonItem>
              </IonList>
            )}

            <h3>Photos ({task.attachments.length + pendingPhotos.length})</h3>
            {task.attachments.length + pendingPhotos.length > 0 && (
              <div className="photo-grid">
                {task.attachments.map((a) => (
                  <figure key={a.id} className={a.id === expandedPhoto ? 'expanded' : undefined}>
                    {/* Tap to enlarge: the stamped details are too small to read in the grid. */}
                    <button
                      type="button"
                      aria-expanded={a.id === expandedPhoto}
                      onClick={() => setExpandedPhoto(a.id === expandedPhoto ? null : a.id)}
                    >
                      <RemoteImage src={config.serverOrigin + a.url} alt={a.note ?? 'Task photo'} />
                    </button>
                    <figcaption>
                      {formatDateTime(a.capturedAt)}
                      <br />
                      {a.location && (
                        <>
                          {formatCoordinates(a.location)}
                          <br />
                        </>
                      )}
                      {describePhotoLocation(a, task.location)}
                    </figcaption>
                  </figure>
                ))}
                {pendingPhotos.map((item) => (
                  <PendingPhoto key={item.id} item={item} task={task} />
                ))}
              </div>
            )}
            {!isTerminalStatus(task.status) && (
              <IonButton expand="block" fill="outline" disabled={saving} onClick={() => void handleTakePhoto(task)}>
                <IonIcon slot="start" icon={cameraOutline} />
                {saving ? 'Saving…' : 'Take photo'}
              </IonButton>
            )}
          </div>
        )}
      </IonContent>
    </IonPage>
  );
}