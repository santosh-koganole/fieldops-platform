import { filterTasks, isOverdue, STATUS_LABEL } from '@fieldops/business-logic';
import { withPendingStatus } from '@fieldops/offline-sync';
import { TASK_STATUSES, type Task, type TaskStatus } from '@fieldops/shared-types';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ErrorState, PriorityBadge, StatusBadge, styles } from '../components/ui';
import { useApi, useReloadOnFocus } from '../hooks/useApi';
import type { ScreenProps } from '../navigation/types';
import { useOffline, useReloadOnSync, useSyncState } from '../offline/OfflineContext';
import { SyncBanner } from '../offline/OfflineViews';
import { colors } from '../theme';
import { formatDateTime } from '../utils/format';

type StatusFilter = TaskStatus | 'all';
const FILTERS: StatusFilter[] = ['all', ...TASK_STATUSES];

export default function TaskListScreen({ navigation }: ScreenProps<'Tasks'>) {
  const offline = useOffline();
  const { items: queued } = useSyncState();
  const { data, error, loading, reload } = useApi(() => offline.loadTasks(), [offline]);
  useReloadOnFocus(reload);
  useReloadOnSync(reload);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');

  // The same filterTasks() the server and the Ionic app use.
  const tasks = useMemo(
    () =>
      filterTasks((data?.data ?? []).map((t) => withPendingStatus(t, queued)), {
        search,
        status: status === 'all' ? undefined : status,
      }),
    [data, queued, search, status],
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={local.filters}>
        <TextInput
          style={styles.input}
          placeholder="Search title, description, address"
          placeholderTextColor={colors.muted}
          value={search}
          onChangeText={setSearch}
          clearButtonMode="while-editing"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => {
            const active = f === status;
            return (
              <Pressable key={f} onPress={() => setStatus(f)} style={[local.chip, active && local.chipActive]}>
                <Text style={[local.chipText, active && { color: '#fff' }]}>{f === 'all' ? 'All' : STATUS_LABEL[f]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <SyncBanner cachedAt={data?.cachedAt} onRefresh={reload} />
      </View>

      {error && (
        <View style={{ padding: 16 }}>
          <ErrorState error={error} onRetry={() => void reload()} />
        </View>
      )}
      {loading && !data && <ActivityIndicator style={{ marginTop: 24 }} />}

      {/* FlatList virtualises: only rows near the viewport are rendered. Use it (not ScrollView + map) for lists. */}
      <FlatList
        data={tasks}
        keyExtractor={(t) => t.id}
        renderItem={({ item }) => (
          <TaskRow task={item} onPress={() => navigation.navigate('TaskDetail', { id: item.id, title: item.title })} />
        )}
        ItemSeparatorComponent={() => <View style={local.separator} />}
        ListEmptyComponent={data ? <Text style={[styles.muted, local.empty]}>No tasks match these filters.</Text> : undefined}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void reload()} />}
      />
    </View>
  );
}

function TaskRow({ task, onPress }: { task: Task; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [local.rowItem, pressed && { backgroundColor: colors.surface }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.h2} numberOfLines={1}>
          {task.title}
        </Text>
        <Text style={styles.muted} numberOfLines={1}>
          {task.location.address}
        </Text>
        <Text style={styles.muted}>
          Due {formatDateTime(task.dueDate)}
          {isOverdue(task) && <Text style={{ color: colors.danger }}> · Overdue</Text>}
        </Text>
      </View>
      <View style={{ gap: 4, alignItems: 'flex-end' }}>
        <StatusBadge status={task.status} />
        <PriorityBadge priority={task.priority} />
      </View>
    </Pressable>
  );
}

const local = StyleSheet.create({
  filters: { padding: 12, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '600' },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 16 },
  empty: { textAlign: 'center', marginTop: 32 },
});
