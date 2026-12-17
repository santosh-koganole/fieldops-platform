import type { TaskPriority, TaskStatus } from '@fieldops/shared-types';

export const colors = {
  primary: '#2563eb',
  danger: '#dc2626',
  text: '#111827',
  muted: '#6b7280',
  border: '#e5e7eb',
  surface: '#f3f4f6',
  background: '#ffffff',
} as const;

export const STATUS_HEX: Record<TaskStatus, string> = {
  pending: '#f59e0b',
  in_progress: '#3b82f6',
  completed: '#22c55e',
  cancelled: '#9ca3af',
};

export const PRIORITY_HEX: Record<TaskPriority, string> = {
  low: '#6b7280',
  medium: '#7c3aed',
  high: '#f59e0b',
  critical: '#dc2626',
};
