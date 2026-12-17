import type { ApiError } from '@fieldops/api-client';
import { PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import type { TaskPriority, TaskStatus } from '@fieldops/shared-types';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, PRIORITY_HEX, STATUS_HEX } from '../theme';

/*
 * React Native has no HTML or CSS: <View> and <Text> map to native views (android.view.View / UIView),
 * styles are JS objects using a Flexbox subset (default flexDirection: 'column'), and all text must be inside <Text>.
 */

export function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

export const StatusBadge = ({ status }: { status: TaskStatus }) => (
  <Badge label={STATUS_LABEL[status]} color={STATUS_HEX[status]} />
);

export const PriorityBadge = ({ priority }: { priority: TaskPriority }) => (
  <Badge label={PRIORITY_LABEL[priority]} color={PRIORITY_HEX[priority]} />
);

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'solid' | 'outline';
  color?: string;
  disabled?: boolean;
  loading?: boolean;
}

export function Button({ title, onPress, variant = 'solid', color = colors.primary, disabled, loading }: ButtonProps) {
  const solid = variant === 'solid';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        solid ? { backgroundColor: color } : { borderColor: color, borderWidth: 1.5 },
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={solid ? '#fff' : color} />
      ) : (
        <Text style={[styles.buttonText, { color: solid ? '#fff' : color }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{error.message}</Text>
      <Button title="Retry" variant="outline" color={colors.danger} onPress={onRetry} />
    </View>
  );
}

export function StatCard({ label, value, color = colors.text }: { label: string; value: string | number; color?: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

/** Plain-View bar chart, like the Ionic app's CSS one: no chart library needed for this. */
export function BarChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: 10 }}>
      {data.map((d) => (
        <View key={d.label} style={styles.barRow}>
          <Text style={[styles.muted, { width: 90 }]}>{d.label}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${(d.value / max) * 100}%`, backgroundColor: d.color }]} />
          </View>
          <Text style={styles.barValue}>{d.value}</Text>
        </View>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { padding: 16, gap: 12 },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text },
  h2: { fontSize: 18, fontWeight: '600', color: colors.text },
  body: { fontSize: 15, color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  card: { padding: 16, borderRadius: 12, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, gap: 12 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  button: { minHeight: 46, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 15, fontWeight: '600' },
  errorBox: { padding: 12, borderRadius: 10, backgroundColor: '#fef2f2', gap: 8 },
  errorText: { color: colors.danger },
  statCard: { flexBasis: '47%', flexGrow: 1, padding: 16, borderRadius: 12, backgroundColor: colors.surface },
  statValue: { fontSize: 28, fontWeight: '700' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 6 },
  barValue: { width: 24, textAlign: 'right', color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
  },
});
