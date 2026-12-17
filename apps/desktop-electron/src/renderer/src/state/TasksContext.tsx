import { toApiError, type ApiError } from '@fieldops/api-client';
import { diffTaskEvents, STATUS_LABEL, type TaskEvent } from '@fieldops/business-logic';
import type { Task, User } from '@fieldops/shared-types';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useCurrentUser } from '../auth/AuthContext';
import { api } from '../services/api';

/** Polling keeps the MVP simple. Production: WebSocket/SSE push from the server. */
const POLL_INTERVAL_MS = 15_000;

interface TasksContextValue {
  tasks: Task[];
  users: User[];
  loading: boolean;
  error: ApiError | null;
  refresh(): Promise<void>;
  /** Apply a task returned by a mutation (create, status change, assign). */
  upsert(task: Task): void;
  userName(id: string | null): string;
}

const TasksContext = createContext<TasksContextValue | null>(null);

function notify(event: TaskEvent): void {
  const { task } = event;
  void window.fieldops.notify(
    event.type === 'assigned'
      ? { title: 'New task assigned', body: `${task.title} – ${task.location.address}`, taskId: task.id }
      : {
          title: 'Task status changed',
          body: `${task.title}: ${STATUS_LABEL[event.from]} → ${STATUS_LABEL[task.status]}`,
          taskId: task.id,
        },
  );
}

function upsertInto(list: readonly Task[], task: Task): Task[] {
  return list.some((t) => t.id === task.id) ? list.map((t) => (t.id === task.id ? task : t)) : [...list, task];
}

/**
 * One store for the task list. The dashboard, table and detail panel all read from it,
 * so a change made in one place shows up everywhere without refetching.
 */
export function TasksProvider({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  // The last known server state, used to detect changes made by OTHER people.
  // null = no baseline yet (don't notify about every task on first load).
  const snapshot = useRef<Task[] | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { items } = await api.tasks.list();
      if (snapshot.current) diffTaskEvents(snapshot.current, items, user.id).forEach(notify);
      snapshot.current = items;
      setTasks(items);
      setError(null);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => window.clearInterval(timer); // clean up, or the interval leaks after sign-out
  }, [refresh]);

  useEffect(() => {
    if (user.role !== 'manager') return;
    api.users
      .list()
      .then(setUsers)
      .catch(() => {
        /* names fall back to ids */
      });
  }, [user.role]);

  const upsert = useCallback((task: Task) => {
    // Update the baseline too, so our own change doesn't come back as a notification.
    snapshot.current = upsertInto(snapshot.current ?? [], task);
    setTasks((list) => upsertInto(list, task));
  }, []);

  const userName = useCallback(
    (id: string | null) => {
      if (!id) return 'Unassigned';
      if (id === user.id) return 'You';
      return users.find((u) => u.id === id)?.name ?? id;
    },
    [users, user.id],
  );

  const value = useMemo(
    () => ({ tasks, users, loading, error, refresh, upsert, userName }),
    [tasks, users, loading, error, refresh, upsert, userName],
  );
  return <TasksContext.Provider value={value}>{children}</TasksContext.Provider>;
}

export function useTasks(): TasksContextValue {
  const ctx = useContext(TasksContext);
  if (!ctx) throw new Error('useTasks must be used inside <TasksProvider>');
  return ctx;
}
