import { formatDistance, haversineKm, STATUS_LABEL } from '@fieldops/business-logic';
import { TASK_STATUSES, type Task, type User } from '@fieldops/shared-types';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useCurrentUser } from '../auth/AuthContext';
import { Button, PriorityBadge, StatusBadge, styles } from '../components/ui';
import { useApi, useReloadOnFocus } from '../hooks/useApi';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import type { ScreenProps } from '../navigation/types';
import { useOffline, useReloadOnSync } from '../offline/OfflineContext';
import { api } from '../services/api';
import { colors, STATUS_HEX } from '../theme';

const BENGALURU = { latitude: 12.9716, longitude: 77.5946, latitudeDelta: 0.3, longitudeDelta: 0.3 };

/** Native map: Apple Maps on iOS, Google Maps on Android. A standalone Android build needs a Google Maps API key. */
export default function MapScreen({ navigation }: ScreenProps<'Map'>) {
  const user = useCurrentUser();
  // The server already scopes tasks to what this user may see.
  const offline = useOffline();
  const { data, error, reload } = useApi(() => offline.loadTasks(), [offline]);
  useReloadOnFocus(reload);
  useReloadOnSync(reload);
  // Only managers see other people's tasks (and may list users), so only they need the assignee.
  const { data: users } = useApi(
    () => (user.role === 'manager' ? api.users.list() : Promise.resolve<User[]>([])),
    [user.role],
  );
  const { location: me, error: locationError, locate } = useCurrentLocation();
  const [locating, setLocating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef<MapView>(null);
  const hasFitted = useRef(false);

  const tasks = data?.data ?? [];
  const selected = tasks.find((t) => t.id === selectedId);

  // Fit to the tasks once, not on every refresh (that would fight the user's panning).
  useEffect(() => {
    if (!mapReady || hasFitted.current || !data?.data.length) return;
    hasFitted.current = true;
    mapRef.current?.fitToCoordinates(
      data.data.map((t) => t.location),
      { edgePadding: { top: 60, right: 60, bottom: 60, left: 60 }, animated: false },
    );
  }, [mapReady, data]);

  function assigneeName(task: Task): string {
    if (!task.assigneeId) return 'Unassigned';
    if (task.assigneeId === user.id) return 'You';
    return users?.find((u) => u.id === task.assigneeId)?.name ?? task.assigneeId;
  }

  async function handleLocate() {
    setLocating(true);
    const fix = await locate();
    setLocating(false);
    if (fix) {
      mapRef.current?.animateToRegion({
        latitude: fix.latitude,
        longitude: fix.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={BENGALURU}
          onMapReady={() => setMapReady(true)}
          // The platform's own blue dot, which follows the user. Needs permission, so wait for the first fix.
          showsUserLocation={me !== null}
          showsMyLocationButton={false}
          toolbarEnabled={false}
        >
          {tasks.map((task) => {
            const active = task.id === selectedId;
            return (
              <Marker
                // Remount on change: Android draws a marker's view into a bitmap.
                key={`${task.id}-${task.status}-${active}`}
                coordinate={task.location}
                anchor={{ x: 0.5, y: 0.5 }}
                zIndex={active ? 1 : 0}
                accessibilityLabel={`${task.title}, ${STATUS_LABEL[task.status]}`}
                onPress={() => setSelectedId(task.id)}
              >
                <View style={local.markerBox}>
                  <View style={[local.marker, { backgroundColor: STATUS_HEX[task.status] }, active && local.markerActive]} />
                </View>
              </Marker>
            );
          })}
        </MapView>

        {(error || locationError) && (
          <View style={local.banner}>
            <Text style={{ color: '#fff' }}>{error ? `Tasks: ${error.message}` : locationError}</Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show my location"
          disabled={locating}
          onPress={() => void handleLocate()}
          style={({ pressed }) => [local.locate, pressed && { opacity: 0.6 }]}
        >
          {locating ? <ActivityIndicator color={colors.primary} /> : <Text style={local.locateText}>My location</Text>}
        </Pressable>
      </View>

      {selected && (
        <View style={local.details}>
          <View style={local.detailsHeader}>
            <Text style={[styles.h2, { flex: 1 }]}>{selected.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={() => setSelectedId(null)}>
              <Text style={styles.h2}>✕</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <StatusBadge status={selected.status} />
            <PriorityBadge priority={selected.priority} />
          </View>
          {user.role === 'manager' && <Text style={styles.body}>Assignee: {assigneeName(selected)}</Text>}
          <Text style={styles.body}>{selected.location.address}</Text>
          {me && <Text style={styles.muted}>{formatDistance(haversineKm(me, selected.location))} away</Text>}
          <Button
            title="Open task"
            onPress={() => navigation.navigate('TaskDetail', { id: selected.id, title: selected.title })}
          />
        </View>
      )}

      <View style={local.legend}>
        {TASK_STATUSES.map((s) => (
          <View key={s} style={local.legendItem}>
            <View style={[local.legendDot, { backgroundColor: STATUS_HEX[s] }]} />
            <Text style={styles.muted}>{STATUS_LABEL[s]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const shadow = { elevation: 4, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } };

const local = StyleSheet.create({
  markerBox: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  marker: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff' },
  markerActive: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: colors.text },
  banner: { position: 'absolute', top: 12, left: 12, right: 12, padding: 10, borderRadius: 8, backgroundColor: colors.danger },
  locate: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    minWidth: 110,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    ...shadow,
  },
  locateText: { color: colors.primary, fontWeight: '600' },
  details: { padding: 16, gap: 8, backgroundColor: colors.background },
  detailsHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    paddingTop: 10,
    paddingBottom: 28, // clears the system gesture bar
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
});
