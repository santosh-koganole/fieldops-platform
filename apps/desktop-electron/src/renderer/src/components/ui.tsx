import { PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import type { TaskPriority, TaskStatus } from '@fieldops/shared-types';

export const STATUS_COLOR: Record<TaskStatus, string> = {
  pending: '#d97706',
  in_progress: '#2563eb',
  completed: '#16a34a',
  cancelled: '#6b7280',
};

export const PRIORITY_COLOR: Record<TaskPriority, string> = {
  low: '#6b7280',
  medium: '#7c3aed',
  high: '#ea580c',
  critical: '#dc2626',
};

export function StatusPill({ status }: { status: TaskStatus }) {
  return (
    <span className="pill" style={{ background: STATUS_COLOR[status] }}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityPill({ priority }: { priority: TaskPriority }) {
  return (
    <span className="pill" style={{ background: PRIORITY_COLOR[priority] }}>
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function StatCard({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="stat-card">
      <div className="stat-value" style={color ? { color } : undefined}>
        {value}
      </div>
      <div className="muted small">{label}</div>
    </div>
  );
}

export function BarChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      {data.map((d) => (
        <div key={d.label} className="bar-row">
          <span>{d.label}</span>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${(d.value / max) * 100}%`, background: d.color }} />
          </div>
          <span className="bar-value">{d.value}</span>
        </div>
      ))}
    </div>
  );
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
