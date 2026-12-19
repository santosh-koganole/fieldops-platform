import { PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import { TASK_PRIORITIES, TASK_STATUSES } from '@fieldops/shared-types';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useCurrentUser } from '../auth/AuthContext';
import { BarChart, Button, ErrorState, StatCard, styles } from '../components/ui';
import { useApi, useReloadOnFocus } from '../hooks/useApi';
import type { ScreenProps } from '../navigation/types';
import { useOffline, useReloadOnSync } from '../offline/OfflineContext';
import { SyncBanner } from '../offline/OfflineViews';
import { colors, PRIORITY_HEX, STATUS_HEX } from '../theme';

export default function DashboardScreen({ navigation }: ScreenProps<'Dashboard'>) {
  const user = useCurrentUser();
  // Same endpoint and DashboardStats type as the Ionic and Electron dashboards.
  const offline = useOffline();
  const { data, error, loading, reload } = useApi(() => offline.loadStats(), [offline]);
  const stats = data?.data;
  useReloadOnFocus(reload);
  useReloadOnSync(reload);

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      refreshControl={<RefreshControl refreshing={loading && !!stats} onRefresh={() => void reload()} />}
    >
      <Text style={styles.h1}>Hello, {user.name}</Text>
      <Text style={styles.muted}>{user.role === 'manager' ? 'All tasks across the team' : 'Tasks assigned to you'}</Text>

      <SyncBanner cachedAt={data?.cachedAt} onRefresh={reload} />
      {error && <ErrorState error={error} onRetry={() => void reload()} />}
      {loading && !stats && <ActivityIndicator style={{ marginTop: 24 }} />}

      {stats && (
        <>
          <View style={[styles.row, { gap: 12 }]}>
            <StatCard label="Total" value={stats.total} />
            <StatCard label="Pending" value={stats.byStatus.pending} color={STATUS_HEX.pending} />
            <StatCard label="In progress" value={stats.byStatus.in_progress} color={STATUS_HEX.in_progress} />
            <StatCard label="Completed" value={stats.byStatus.completed} color={STATUS_HEX.completed} />
            <StatCard label="Overdue" value={stats.overdue} color={colors.danger} />
            <StatCard label="Completion" value={`${Math.round(stats.completionRate * 100)}%`} />
          </View>

          <View style={styles.card}>
            <Text style={styles.h2}>Tasks by status</Text>
            <BarChart data={TASK_STATUSES.map((s) => ({ label: STATUS_LABEL[s], value: stats.byStatus[s], color: STATUS_HEX[s] }))} />
          </View>

          <View style={styles.card}>
            <Text style={styles.h2}>Tasks by priority</Text>
            <BarChart
              data={TASK_PRIORITIES.map((p) => ({ label: PRIORITY_LABEL[p], value: stats.byPriority[p], color: PRIORITY_HEX[p] }))}
            />
          </View>
        </>
      )}

      <Button title="View tasks" onPress={() => navigation.navigate('Tasks')} />
      <Button title="Map" variant="outline" onPress={() => navigation.navigate('Map')} />
    </ScrollView>
  );
}
