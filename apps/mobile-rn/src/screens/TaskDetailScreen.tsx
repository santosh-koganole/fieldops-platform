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
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import { config } from '../config';
import { capturePhoto } from '../services/device';
import { useCurrentUser } from '../auth/AuthContext';
import { Badge, Button, ErrorState, PriorityBadge, StatusBadge, styles } from '../components/ui';
import { usePhotoStamp } from '../components/PhotoStamp';
import { useApi } from '../hooks/useApi';
import { useLiveLocation } from '../hooks/useCurrentLocation';
import type { ScreenProps } from '../navigation/types';
import { useOffline, useReloadOnSync, useSyncState } from '../offline/OfflineContext';
import { FailedStatusChanges, PendingPhoto, SyncBanner } from '../offline/OfflineViews';
import { api } from '../services/api';
import { getLastFix, getPhotoLocation } from '../services/location';
import { colors, STATUS_HEX } from '../theme';
import { formatDateTime } from '../utils/format';

function notify(message: string) {
  // No toast primitive on iOS; a production app would use a small toast library.
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
}

export default function TaskDetailScreen({ route }: ScreenProps<'TaskDetail'>) {
  const { id } = route.params;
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
  const me = useLiveLocation();
  const { stamp, stampView } = usePhotoStamp();
  const [saving, setSaving] = useState(false);
  const [expandedPhoto, setExpandedPhoto] = useState<string | null>(null);

  const technicians = useMemo(() => (users ?? []).filter((u) => u.role === 'technician'), [users]);
  // Shared rules decide which buttons appear. The server enforces the same rules.
  const nextStatuses = task ? ALLOWED_TRANSITIONS[task.status].filter((to) => hasStatusPermission(user, task, to)) : [];

  /** The action returns null when the change was queued because the server can't be reached. */
  async function mutate(action: () => Promise<Task | null>, successMessage: string) {
    setSaving(true);
    try {
      const updated = await action();
      if (updated) setData({ data: updated, cachedAt: null });
      notify(updated ? successMessage : 'Saved on this phone. It will sync when you are online.');
    } catch (e) {
      const err = toApiError(e);
      if (err.conflict) {
        // Optimistic concurrency (HTTP 409): show the server's version and let the user decide again.
        setData({ data: err.conflict.serverTask, cachedAt: null });
        Alert.alert('Task was updated', 'Someone else changed this task. You are now seeing the latest version. Please try again.');
      } else {
        Alert.alert('Could not save', err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleTakePhoto(t: Task) {
    try {
      const photo = await capturePhoto();
      if (!photo) return; // user cancelled

      // Save first. From here on, no network, no GPS or a closed app can't lose the photo.
      const capturedAt = new Date();
      const { mimeType, dataBase64 } = photo;
      const photoId = await offline.addPhoto({
        taskId: t.id,
        mimeType,
        dataBase64,
        capturedAt: capturedAt.toISOString(),
        fix: getLastFix(),
      });

      // Then add proof of work: the position now, not where the phone is when it syncs.
      const fix = await getPhotoLocation();
      // If stamping fails, send the plain photo: the position is still stored with it.
      const stampedBase64 = await stamp(photo, capturedAt, fix).catch(() => undefined);
      await offline.finishPhoto(photoId, { stampedBase64, fix });
    } catch (e) {
      Alert.alert('Photo', e instanceof Error ? e.message : String(e));
    }
  }

  if (error && !task) {
    return (
      <View style={styles.screen}>
        <ErrorState error={error} onRetry={() => void reload()} />
      </View>
    );
  }
  if (loading && !task) return <ActivityIndicator style={{ marginTop: 32 }} />;
  if (!task) return null;

  const assignee = !task.assigneeId
    ? 'Unassigned'
    : task.assigneeId === user.id
      ? 'You'
      : (users?.find((u) => u.id === task.assigneeId)?.name ?? task.assigneeId);

  return (
    <View style={{ flex: 1 }}>
      {stampView}
      <ScrollView contentContainerStyle={styles.screen}>
        <SyncBanner cachedAt={data?.cachedAt} onRefresh={reload} />
        {error && <ErrorState error={error} onRetry={() => void reload()} />}
        <Text style={styles.h1}>{task.title}</Text>
        <View style={styles.row}>
          <StatusBadge status={task.status} />
          <PriorityBadge priority={task.priority} />
          {isOverdue(task) && <Badge label="Overdue" color={colors.danger} />}
        </View>
        <Text style={styles.body}>{task.description}</Text>

        <View style={styles.card}>
          <Field label="Address" value={task.location.address}>
            {me && <Text style={styles.muted}>{formatDistance(haversineKm(me, task.location))} from you</Text>}
          </Field>
          <Field label="Due" value={formatDateTime(task.dueDate)} />
          <Field label="Assignee" value={assignee} />
          <Field label="Version" value={`v${task.version} · updated ${formatDateTime(task.updatedAt)}`} />
          <Button
            title="Navigate"
            variant="outline"
            // Opens the Google Maps app if installed (deep link), otherwise the browser.
            onPress={() =>
              void Linking.openURL(
                `https://www.google.com/maps/dir/?api=1&destination=${task.location.latitude},${task.location.longitude}`,
              )
            }
          />
        </View>

        <FailedStatusChanges items={queued} />
        {nextStatuses.length > 0 && (
          <>
            <Text style={styles.h2}>Update status</Text>
            <View style={[styles.row, { gap: 8 }]}>
              {nextStatuses.map((to) => (
                <View key={to} style={{ flexGrow: 1 }}>
                  <Button
                    title={STATUS_LABEL[to]}
                    color={STATUS_HEX[to]}
                    disabled={saving}
                    onPress={() =>
                      void mutate(
                        () => offline.updateStatus(task, to),
                        `Marked as ${STATUS_LABEL[to]}`,
                      )
                    }
                  />
                </View>
              ))}
            </View>
          </>
        )}

        {user.role === 'manager' && !isTerminalStatus(task.status) && (
          <>
            <Text style={styles.h2}>Assign to</Text>
            <View style={[styles.row, { gap: 8 }]}>
              {[{ id: null, name: 'Unassigned' }, ...technicians].map((t) => {
                const active = task.assigneeId === t.id;
                return (
                  <Pressable
                    key={t.id ?? 'none'}
                    disabled={saving || active}
                    onPress={() =>
                      void mutate(
                        () => api.tasks.assign(task.id, { assigneeId: t.id, version: task.version }),
                        t.id ? `Assigned to ${t.name}` : 'Task unassigned',
                      )
                    }
                    style={[local.chip, active && local.chipActive]}
                  >
                    <Text style={[local.chipText, active && { color: '#fff' }]}>{t.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        <Text style={styles.h2}>Photos ({task.attachments.length + pendingPhotos.length})</Text>
        <View style={local.photoGrid}>
          {task.attachments.map((a) => (
            <View key={a.id} style={a.id === expandedPhoto ? local.photoExpanded : local.photo}>
              {/* No mixed-content rule in RN: <Image> loads http URLs directly (Android cleartext policy permitting). */}
              {/* Tap to enlarge: the stamped details are too small to read in the grid. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Task photo"
                accessibilityState={{ expanded: a.id === expandedPhoto }}
                onPress={() => setExpandedPhoto(a.id === expandedPhoto ? null : a.id)}
              >
                <TaskPhoto uri={config.serverOrigin + a.url} expanded={a.id === expandedPhoto} />
              </Pressable>
              <Text style={styles.muted}>{formatDateTime(a.capturedAt)}</Text>
              {a.location && <Text style={styles.muted}>{formatCoordinates(a.location)}</Text>}
              <Text style={styles.muted}>{describePhotoLocation(a, task.location)}</Text>
            </View>
          ))}
          {pendingPhotos.map((item) => (
            <PendingPhoto key={item.id} item={item} task={task} style={local.photo} imageStyle={local.photoImage} />
          ))}
        </View>
        {!isTerminalStatus(task.status) && (
          <Button title="Take photo" variant="outline" disabled={saving} onPress={() => void handleTakePhoto(task)} />
        )}
      </ScrollView>
    </View>
  );
}

/** Cropped to 4:3 in the grid; whole photo when expanded. */
function TaskPhoto({ uri, expanded }: { uri: string; expanded: boolean }) {
  const [aspectRatio, setAspectRatio] = useState(4 / 3);
  return (
    <Image
      source={{ uri }}
      style={[local.photoImage, expanded && { aspectRatio }]}
      resizeMode="cover"
      onLoad={({ nativeEvent: { source } }) => setAspectRatio(source.width / source.height)}
    />
  );
}

function Field({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.body}>{value}</Text>
      {children}
    </View>
  );
}

const local = StyleSheet.create({
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '600' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photo: { width: '47%', gap: 2 },
  photoExpanded: { width: '100%', gap: 2 },
  photoImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: colors.surface },
});
