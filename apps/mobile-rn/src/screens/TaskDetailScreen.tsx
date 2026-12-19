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
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import type { ScreenProps } from '../navigation/types';
import { api } from '../services/api';
import { colors, STATUS_HEX } from '../theme';
import { formatDateTime } from '../utils/format';

function notify(message: string) {
  // No toast primitive on iOS; a production app would use a small toast library.
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
}

export default function TaskDetailScreen({ route }: ScreenProps<'TaskDetail'>) {
  const { id } = route.params;
  const user = useCurrentUser();
  const { data: task, error, loading, reload, setData } = useApi(() => api.tasks.get(id), [id]);
  const { data: users } = useApi(
    () => (user.role === 'manager' ? api.users.list() : Promise.resolve<User[]>([])),
    [user.role],
  );
  const { location: me, locate } = useCurrentLocation();
  const { stamp, stampView } = usePhotoStamp();
  const [saving, setSaving] = useState(false);
  const [expandedPhoto, setExpandedPhoto] = useState<string | null>(null);

  const technicians = useMemo(() => (users ?? []).filter((u) => u.role === 'technician'), [users]);
  // Shared rules decide which buttons appear. The server enforces the same rules.
  const nextStatuses = task ? ALLOWED_TRANSITIONS[task.status].filter((to) => hasStatusPermission(user, task, to)) : [];

  async function mutate(action: () => Promise<Task>, successMessage: string) {
    setSaving(true);
    try {
      setData(await action());
      notify(successMessage);
    } catch (e) {
      const err = toApiError(e);
      if (err.conflict) {
        // Optimistic concurrency (HTTP 409): show the server's version and let the user decide again.
        setData(err.conflict.serverTask);
        Alert.alert('Task was updated', 'Someone else changed this task. You are now seeing the latest version. Please try again.');
      } else {
        Alert.alert('Could not save', err.message);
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
      Alert.alert('Camera', e instanceof Error ? e.message : String(e));
      return;
    }
    if (!photo) return; // user cancelled

    // Tag with a fresh GPS fix as proof of work. A missing fix must not block the upload.
    const capturedAt = new Date();
    setSaving(true); // GPS and the stamp can take several seconds; mutate() clears this
    const fix = await locate();
    const location = fix ? { latitude: fix.latitude, longitude: fix.longitude } : null;
    const { mimeType } = photo;
    // If stamping fails, upload the plain photo: the location is still stored with it.
    const dataBase64 = await stamp(photo, capturedAt, fix).catch(() => photo.dataBase64);
    await mutate(
      () => api.tasks.addAttachment(t.id, { mimeType, dataBase64, capturedAt: capturedAt.toISOString(), location }),
      location ? 'Photo uploaded' : 'Photo uploaded without location',
    );
  }

  if (error) {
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
                        () => api.tasks.updateStatus(task.id, { status: to, version: task.version }),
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

        <Text style={styles.h2}>Photos ({task.attachments.length})</Text>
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
              <Text style={styles.muted}>
                {a.location
                  ? `${formatDistance(haversineKm(a.location, task.location))} from site${
                      isOnSite(a.location, task.location) ? ' ✓ on site' : ''
                    }`
                  : 'No location'}
              </Text>
            </View>
          ))}
        </View>
        {!isTerminalStatus(task.status) && (
          <Button title="Take photo" variant="outline" loading={saving} onPress={() => void handleTakePhoto(task)} />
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
