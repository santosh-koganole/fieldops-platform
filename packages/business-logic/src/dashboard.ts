import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type DashboardStats,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@fieldops/shared-types';
import { isOverdue } from './taskRules';

function zeroCounts<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
}

export function computeDashboardStats(tasks: readonly Task[], now: Date = new Date()): DashboardStats {
  const byStatus = zeroCounts<TaskStatus>(TASK_STATUSES);
  const byPriority = zeroCounts<TaskPriority>(TASK_PRIORITIES);
  let overdue = 0;

  for (const task of tasks) {
    byStatus[task.status] += 1;
    byPriority[task.priority] += 1;
    if (isOverdue(task, now)) overdue += 1;
  }

  const countable = tasks.length - byStatus.cancelled;
  return {
    total: tasks.length,
    byStatus,
    byPriority,
    overdue,
    completionRate: countable === 0 ? 0 : byStatus.completed / countable,
  };
}