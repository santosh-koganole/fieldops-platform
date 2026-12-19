import { toApiError } from '@fieldops/api-client';
import {
  ALLOWED_TRANSITIONS,
  formatCoordinates,
  formatDistance,
  hasStatusPermission,
  haversineKm,
  isOnSite,
  isOverdue,
  isTerminalStatus,
  STATUS_LABEL,
} from '@fieldops/business-logic';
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
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import { api } from '../services/api';
import { capturePhoto, toJpeg } from '../services/device';
import { stampPhoto } from '../services/photoStamp';
import { formatDateTime } from '../utils/format';

export default function TaskDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const user = useCurrentUser();
  const { data: task, error, loading, reload, setData } = useApi(() => api.tasks.get(id), [id]);
  const { data: users } = useApi(
    () => (user.role === 'manager' ? api.users.list() : Promise.resolve<User[]>([])),
    [user.role],
  );
  const [saving, setSaving] = useState(false);
  const [expandedPhoto, setExpandedPhoto] = useState<string | null>(null);
  const [presentToast] = useIonToast();
  const [presentAlert] = useIonAlert();
  const { location: me, locate } = useCurrentLocation();

  const technicians = useMemo(() => (users ?? []).filter((u) => u.role === 'technician'), [users]);

  // Shared rules decide which buttons appear. The server enforces the same rules.
  const nextStatuses = task ? ALLOWED_TRANSITIONS[task.status].filter((to) => hasStatusPermission(user, task, to)) : [];

  function assigneeLabel(t: Task): string {
    if (!t.assigneeId) return 'Unassigned';
    if (t.assigneeId === user.id) return 'You';
    return users?.find((u) => u.id === t.assigneeId)?.name ?? t.assigneeId;
  }

  async function mutate(action: () => Promise<Task>, successMessage: string) {
    setSaving(true);
    try {
      setData(await action());
      void presentToast({ message: successMessage, duration: 1500 });
    } catch (e) {
      const err = toApiError(e);
      if (err.conflict) {
        // Optimistic concurrency: show the server's version and let the user decide again.
        setData(err.conflict.serverTask);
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
    let photo;
    try {
      photo = await capturePhoto();
    } catch (e) {
      void presentToast({ message: e instanceof Error ? e.message : String(e), duration: 2500, color: 'danger' });
      return;
    }
    if (!photo) return; // user cancelled

    // Tag with a fresh GPS fix as proof of work. A missing fix must not block the upload.
    const capturedAt = new Date();
    setSaving(true); // GPS and the stamp can take several seconds; mutate() clears this
    const fix = await locate(0);
    const location = fix ? { latitude: fix.latitude, longitude: fix.longitude } : null;
    await mutate(
      async () => {
        await stampPhoto(photo, capturedAt, fix);
        return api.tasks.addAttachment(t.id, { ...toJpeg(photo), capturedAt: capturedAt.toISOString(), location });
      },
      location ? 'Photo uploaded' : 'Photo uploaded without location',
    );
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
                        () => api.tasks.updateStatus(task.id, { status: to, version: task.version }),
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

            <h3>Photos ({task.attachments.length})</h3>
            {task.attachments.length > 0 && (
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
                      {a.location
                        ? `${formatDistance(haversineKm(a.location, task.location))} from site${
                            isOnSite(a.location, task.location) ? ' ✓ on site' : ''
                          }`
                        : 'No location'}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
            {!isTerminalStatus(task.status) && (
              <IonButton expand="block" fill="outline" disabled={saving} onClick={() => void handleTakePhoto(task)}>
                <IonIcon slot="start" icon={cameraOutline} />
                {saving ? 'Uploading…' : 'Take photo'}
              </IonButton>
            )}
          </div>
        )}
      </IonContent>
    </IonPage>
  );
}