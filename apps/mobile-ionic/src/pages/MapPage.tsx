import { formatDistance, haversineKm, STATUS_LABEL } from '@fieldops/business-logic';
import { TASK_STATUSES, type Task, type User } from '@fieldops/shared-types';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react';
import { closeOutline, locateOutline } from 'ionicons/icons';
import { useCallback, useState } from 'react';
import { useCurrentUser } from '../auth/AuthContext';
import { PriorityBadge, StatusBadge } from '../components/badges';
import { STATUS_HEX, TaskMap } from '../components/TaskMap';
import { useApi, useReloadOnReturn } from '../hooks/useApi';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import { useOffline, useReloadOnSync } from '../offline/OfflineContext';
import { api } from '../services/api';

export default function MapPage() {
  const router = useIonRouter();
  const user = useCurrentUser();
  // The server already scopes tasks to what this user may see.
  const offline = useOffline();
  const { data, error, reload } = useApi(() => offline.loadTasks(), [offline]);
  useReloadOnReturn(reload);
  useReloadOnSync(reload);
  // Only managers see other people's tasks (and may list users), so only they need the assignee.
  const { data: users } = useApi(
    () => (user.role === 'manager' ? api.users.list() : Promise.resolve<User[]>([])),
    [user.role],
  );
  const { location: me, error: locationError, loading: locating, locate } = useCurrentLocation();
  const [selected, setSelected] = useState<Task | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);

  const tasks = data?.data ?? [];
  // Keep the card in step with refreshed data.
  const selectedTask = selected ? (tasks.find((t) => t.id === selected.id) ?? selected) : null;

  const assigneeName = useCallback(
    (task: Task): string => {
      if (!task.assigneeId) return 'Unassigned';
      if (task.assigneeId === user.id) return 'You';
      return users?.find((u) => u.id === task.assigneeId)?.name ?? task.assigneeId;
    },
    [users, user.id],
  );

  async function handleLocate() {
    if (await locate()) setRecenterKey((k) => k + 1);
  }

  return (
    <IonPage className="map-page">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/dashboard" />
          </IonButtons>
          <IonTitle>Map</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={() => void handleLocate()} disabled={locating} aria-label="Show my location">
              {locating ? <IonSpinner name="crescent" /> : <IonIcon slot="icon-only" icon={locateOutline} />}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      {/* scrollY off: touch gestures belong to the map, not the page. */}
      <IonContent scrollY={false}>
        <TaskMap
          tasks={tasks}
          me={me}
          selectedId={selectedTask?.id ?? null}
          onSelect={setSelected}
          recenterKey={recenterKey}
          assigneeName={user.role === 'manager' ? assigneeName : undefined}
        />

        {(error || locationError) && (
          <div className="map-banner">{error ? `Tasks: ${error.message}` : locationError}</div>
        )}

        <div className="map-legend">
          {TASK_STATUSES.map((s) => (
            <span key={s}>
              <i style={{ background: STATUS_HEX[s] }} />
              {STATUS_LABEL[s]}
            </span>
          ))}
        </div>

        {selectedTask && (
          <IonCard className="map-card">
            <IonCardContent>
              <div className="map-card-header">
                <h2>{selectedTask.title}</h2>
                <IonButton fill="clear" size="small" onClick={() => setSelected(null)} aria-label="Close">
                  <IonIcon slot="icon-only" icon={closeOutline} />
                </IonButton>
              </div>
              <div className="badge-row">
                <StatusBadge status={selectedTask.status} />
                <PriorityBadge priority={selectedTask.priority} />
              </div>
              {user.role === 'manager' && <p>Assignee: {assigneeName(selectedTask)}</p>}
              <p>{selectedTask.location.address}</p>
              {me && <p>{formatDistance(haversineKm(me, selectedTask.location))} away</p>}
              <IonButton expand="block" onClick={() => router.push(`/tasks/${selectedTask.id}`)}>
                Open task
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}
      </IonContent>
    </IonPage>
  );
}
