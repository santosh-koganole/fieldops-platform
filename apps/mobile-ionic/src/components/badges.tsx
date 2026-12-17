import { PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import type { TaskPriority, TaskStatus } from '@fieldops/shared-types';
import { IonBadge } from '@ionic/react';

// Ionic colour names: these belong to this app's UI, not to the shared packages.
export const STATUS_COLOR: Record<TaskStatus, string> = {
  pending: 'warning',
  in_progress: 'primary',
  completed: 'success',
  cancelled: 'medium',
};

export const PRIORITY_COLOR: Record<TaskPriority, string> = {
  low: 'medium',
  medium: 'tertiary',
  high: 'warning',
  critical: 'danger',
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <IonBadge color={STATUS_COLOR[status]}>{STATUS_LABEL[status]}</IonBadge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <IonBadge color={PRIORITY_COLOR[priority]}>{PRIORITY_LABEL[priority]}</IonBadge>;
}