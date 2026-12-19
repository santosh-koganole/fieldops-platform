import { PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import { TASK_PRIORITIES, TASK_STATUSES } from '@fieldops/shared-types';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
  useIonAlert,
} from '@ionic/react';
import { logOutOutline, mapOutline } from 'ionicons/icons';
import { useAuth, useCurrentUser } from '../auth/AuthContext';
import { PRIORITY_COLOR, STATUS_COLOR } from '../components/badges';
import { BarChart, StatCard } from '../components/charts';
import { ErrorState } from '../components/ErrorState';
import { useApi, useReloadOnReturn } from '../hooks/useApi';
import { useOffline, useReloadOnSync, useSyncState } from '../offline/OfflineContext';
import { SyncBanner } from '../offline/SyncBanner';

export default function DashboardPage() {
  const user = useCurrentUser();
  const { signOut } = useAuth();
  const offline = useOffline();
  const { items } = useSyncState();
  const [presentAlert] = useIonAlert();
  const { data, error, loading, reload } = useApi(() => offline.loadStats(), [offline]);
  const stats = data?.data;
  useReloadOnReturn(reload);
  useReloadOnSync(reload);

  function handleSignOut() {
    if (items.length === 0) return void signOut();
    void presentAlert({
      header: 'Changes not sent yet',
      message: `${items.length} waiting on this phone. They stay here and are sent after you sign in again.`,
      buttons: ['Cancel', { text: 'Sign out', handler: () => void signOut() }],
    });
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Dashboard</IonTitle>
          <IonButtons slot="end">
            <IonButton aria-label="Sign out" onClick={handleSignOut}>
              <IonIcon slot="icon-only" icon={logOutOutline} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <IonRefresher slot="fixed" onIonRefresh={(e) => void reload().finally(() => e.detail.complete())}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="page-max">
          <h2>Hello, {user.name}</h2>
          <IonText color="medium">
            <p>{user.role === 'manager' ? 'All tasks across the team' : 'Tasks assigned to you'}</p>
          </IonText>

          <SyncBanner cachedAt={data?.cachedAt} onRefresh={reload} />
          {error && <ErrorState error={error} onRetry={reload} />}
          {loading && !stats && (
            <div className="ion-text-center">
              <IonSpinner />
            </div>
          )}

          {stats && (
            <>
              <div className="stat-grid">
                <StatCard label="Total" value={stats.total} />
                <StatCard label="Pending" value={stats.byStatus.pending} color="warning" />
                <StatCard label="In progress" value={stats.byStatus.in_progress} color="primary" />
                <StatCard label="Completed" value={stats.byStatus.completed} color="success" />
                <StatCard label="Overdue" value={stats.overdue} color="danger" />
                <StatCard label="Completion" value={`${Math.round(stats.completionRate * 100)}%`} />
              </div>

              <IonCard>
                <IonCardHeader>
                  <IonCardTitle>Tasks by status</IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  <BarChart
                    data={TASK_STATUSES.map((s) => ({ label: STATUS_LABEL[s], value: stats.byStatus[s], color: STATUS_COLOR[s] }))}
                  />
                </IonCardContent>
              </IonCard>

              <IonCard>
                <IonCardHeader>
                  <IonCardTitle>Tasks by priority</IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  <BarChart
                    data={TASK_PRIORITIES.map((p) => ({ label: PRIORITY_LABEL[p], value: stats.byPriority[p], color: PRIORITY_COLOR[p] }))}
                  />
                </IonCardContent>
              </IonCard>
            </>
          )}

          <IonButton expand="block" routerLink="/tasks">
            View tasks
          </IonButton>
          <IonButton expand="block" fill="outline" routerLink="/map">
            <IonIcon slot="start" icon={mapOutline} />
            Map
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
}