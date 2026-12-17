import type { Task, TaskStatus } from '@fieldops/shared-types';

export type TaskEvent =
  | { type: 'assigned'; task: Task }
  | { type: 'statusChanged'; task: Task; from: TaskStatus };

/**
 * Compares two snapshots of the task list and returns what a user should be notified about:
 * - a task newly assigned to them
 * - a status change on a task they can see
 * Pure and platform-agnostic: Electron shows these as desktop notifications,
 * mobile apps could show them as local notifications.
 */
export function diffTaskEvents(previous: readonly Task[], next: readonly Task[], userId: string): TaskEvent[] {
  const before = new Map(previous.map((task) => [task.id, task]));
  const events: TaskEvent[] = [];

  for (const task of next) {
    const old = before.get(task.id);
    if (task.assigneeId === userId && old?.assigneeId !== userId) {
      events.push({ type: 'assigned', task });
    } else if (old && old.status !== task.status) {
      events.push({ type: 'statusChanged', task, from: old.status });
    }
  }
  return events;
}
