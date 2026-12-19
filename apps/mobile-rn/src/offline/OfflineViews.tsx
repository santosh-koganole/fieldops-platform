import { describePhotoLocation, formatCoordinates, STATUS_LABEL } from '@fieldops/business-logic';
import type { OutboxItem, PhotoItem } from '@fieldops/offline-sync';
import type { Task } from '@fieldops/shared-types';
import { useEffect, useState } from 'react';
import { Alert, Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { Badge, Button, styles } from '../components/ui';
import { colors } from '../theme';
import { formatDateTime } from '../utils/format';
import { useOffline, useSyncState } from './OfflineContext';

/** Tells the user that they see saved data and what still has to be sent. Hidden when neither applies. */
export function SyncBanner({ cachedAt, onRefresh }: { cachedAt?: string | null; onRefresh: () => unknown }) {
  const session = useOffline();
  const { items, syncing } = useSyncState();
  const failed = items.filter((i) => i.state === 'failed').length;
  const waiting = items.length - failed;
  if (!cachedAt && items.length === 0) return null;

  return (
    <View style={local.banner}>
      <View style={{ flex: 1 }}>
        {cachedAt && <Text style={styles.muted}>Offline. Last updated {formatDateTime(cachedAt)}</Text>}
        {waiting > 0 && (
          <Text style={styles.muted}>{waiting === 1 ? '1 change' : `${waiting} changes`} waiting to sync</Text>
        )}
        {failed > 0 && (
          <Text style={styles.errorText}>
            {failed === 1 ? '1 change' : `${failed} changes`} could not be sent. Open the task to fix it.
          </Text>
        )}
      </View>
      <Button
        title="Sync now"
        variant="outline"
        loading={syncing}
        onPress={() => {
          void session.sync();
          void onRefresh();
        }}
      />
    </View>
  );
}

const STATE_LABEL = { preparing: 'Getting location…', waiting: 'Waiting to sync', failed: 'Not sent' } as const;

interface PendingPhotoProps {
  item: PhotoItem;
  task: Task;
  style: StyleProp<ViewStyle>;
  imageStyle: StyleProp<ImageStyle>;
}

/** Shown in the photo grid next to the photos that are already on the server. */
export function PendingPhoto({ item, task, style, imageStyle }: PendingPhotoProps) {
  const session = useOffline();
  const [uri, setUri] = useState<string>();

  // item.file changes once the photo has been stamped.
  useEffect(() => {
    let current = true;
    void session.readPhoto(item).then((base64) => {
      if (current && base64) setUri(`data:${item.mimeType};base64,${base64}`);
    });
    return () => {
      current = false;
    };
  }, [session, item.id, item.file]);

  return (
    <View style={style}>
      <Image source={uri ? { uri } : undefined} style={imageStyle} accessibilityLabel="Task photo, not sent yet" />
      <Badge label={STATE_LABEL[item.state]} color={item.state === 'failed' ? colors.danger : '#b45309'} />
      <Text style={styles.muted}>{formatDateTime(item.capturedAt)}</Text>
      {item.state !== 'preparing' && (
        <>
          {item.fix && <Text style={styles.muted}>{formatCoordinates(item.fix)}</Text>}
          <Text style={styles.muted}>
            {describePhotoLocation(
              { capturedAt: item.capturedAt, location: item.fix, locationAt: item.fix?.at },
              task.location,
            )}
          </Text>
        </>
      )}
      {item.state === 'failed' && <FailedActions item={item} />}
    </View>
  );
}

/** Status changes the server refused. Nothing is dropped silently: the user decides. */
export function FailedStatusChanges({ items }: { items: readonly OutboxItem[] }) {
  return items.map(
    (item) =>
      item.type === 'status' &&
      item.state === 'failed' && (
        <View key={item.id} style={styles.errorBox}>
          <Text style={styles.body}>Not sent: {STATUS_LABEL[item.status]}</Text>
          <FailedActions item={item} />
        </View>
      ),
  );
}

function FailedActions({ item }: { item: OutboxItem }) {
  const session = useOffline();

  function confirmDiscard() {
    Alert.alert(
      item.type === 'photo' ? 'Delete this photo?' : 'Discard this change?',
      'It has not been sent and cannot be recovered.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void session.discard(item.id) },
      ],
    );
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.errorText}>{item.error}</Text>
      <Button title="Retry" variant="outline" onPress={() => void session.retry(item.id)} />
      <Button title="Discard" variant="outline" color={colors.danger} onPress={confirmDiscard} />
    </View>
  );
}

const local = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: colors.surface },
});
