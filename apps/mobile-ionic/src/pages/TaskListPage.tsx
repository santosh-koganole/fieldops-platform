import { filterTasks, isOverdue, PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import { withPendingStatus } from '@fieldops/offline-sync';
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from '@fieldops/shared-types';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useMemo, useState } from 'react';
import { PriorityBadge, StatusBadge } from '../components/badges';
import { ErrorState } from '../components/ErrorState';
import { useApi, useReloadOnReturn } from '../hooks/useApi';
import { useOffline, useReloadOnSync, useSyncState } from '../offline/OfflineContext';
import { SyncBanner } from '../offline/SyncBanner';
import { formatDateTime } from '../utils/format';

type StatusFilter = TaskStatus | 'all';
type PriorityFilter = TaskPriority | 'all';

export default function TaskListPage() {
  const offline = useOffline();
  const { items: queued } = useSyncState();
  const { data, error, loading, reload } = useApi(() => offline.loadTasks(), [offline]);
  useReloadOnReturn(reload);
  useReloadOnSync(reload);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [priority, setPriority] = useState<PriorityFilter>('all');

  // The same filterTasks() the server uses. Filtering locally means the list keeps working offline.
  const tasks = useMemo(
    () =>
      filterTasks((data?.data ?? []).map((t) => withPendingStatus(t, queued)), {
        search,
        status: status === 'all' ? undefined : status,
        priority: priority === 'all' ? undefined : priority,
      }),
    [data, queued, search, status, priority],
  );

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/dashboard" />
          </IonButtons>
          <IonTitle>Tasks</IonTitle>
        </IonToolbar>
        <IonToolbar>
          <IonSearchbar
            value={search}
            debounce={250}
            placeholder="Search title, description, address"
            onIonInput={(e) => setSearch(e.detail.value ?? '')}
          />
        </IonToolbar>
        <IonToolbar>
          <IonSegment scrollable value={status} onIonChange={(e) => setStatus((e.detail.value as StatusFilter) ?? 'all')}>
            <IonSegmentButton value="all">
              <IonLabel>All</IonLabel>
            </IonSegmentButton>
            {TASK_STATUSES.map((s) => (
              <IonSegmentButton key={s} value={s}>
                <IonLabel>{STATUS_LABEL[s]}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={(e) => void reload().finally(() => e.detail.complete())}>
          <IonRefresherContent />
        </IonRefresher>

        <IonItem lines="full">
          <IonSelect
            label="Priority"
            interface="popover"
            value={priority}
            onIonChange={(e) => setPriority(e.detail.value as PriorityFilter)}
          >
            <IonSelectOption value="all">All</IonSelectOption>
            {TASK_PRIORITIES.map((p) => (
              <IonSelectOption key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </IonSelectOption>
            ))}
          </IonSelect>
        </IonItem>

        <SyncBanner cachedAt={data?.cachedAt} onRefresh={reload} />
        {error && <ErrorState error={error} onRetry={reload} />}
        {loading && !data && (
          <div className="ion-padding ion-text-center">
            <IonSpinner />
          </div>
        )}
        {data && tasks.length === 0 && (
          <p className="ion-padding ion-text-center">
            <IonText color="medium">No tasks match these filters.</IonText>
          </p>
        )}

        <IonList>
          {tasks.map((task) => (
            <IonItem key={task.id} routerLink={`/tasks/${task.id}`} detail>
              <IonLabel>
                <h2>{task.title}</h2>
                <p>{task.location.address}</p>
                <p>
                  Due {formatDateTime(task.dueDate)}
                  {isOverdue(task) && <IonText color="danger"> · Overdue</IonText>}
                </p>
              </IonLabel>
              <div slot="end" className="badge-stack">
                <StatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
              </div>
            </IonItem>
          ))}
        </IonList>
      </IonContent>
    </IonPage>
  );
}