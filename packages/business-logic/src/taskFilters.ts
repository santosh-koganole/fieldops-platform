import type { Task, TaskPriority, TaskQuery } from '@fieldops/shared-types';

export function filterTasks(tasks: readonly Task[], query: TaskQuery): Task[] {
  const search = query.search?.trim().toLowerCase();
  const since = query.updatedSince ? Date.parse(query.updatedSince) : Number.NaN;

  return tasks.filter((task) => {
    if (query.status && task.status !== query.status) return false;
    if (query.priority && task.priority !== query.priority) return false;
    if (query.assigneeId && task.assigneeId !== query.assigneeId) return false;
    if (!Number.isNaN(since) && Date.parse(task.updatedAt) < since) return false;
    if (search) {
      const haystack = `${task.title} ${task.description} ${task.location.address}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

const PRIORITY_WEIGHT: Record<TaskPriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Most urgent first, then the earliest due date. Returns a new array. */
export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] ||
      Date.parse(a.dueDate) - Date.parse(b.dueDate),
  );
}