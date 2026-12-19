import { computeDashboardStats, PRIORITY_LABEL, STATUS_LABEL } from '@fieldops/business-logic';
import { TASK_PRIORITIES, TASK_STATUSES } from '@fieldops/shared-types';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCurrentUser } from '../auth/AuthContext';
import { TaskMap } from '../components/TaskMap';
import { BarChart, PRIORITY_COLOR, STATUS_COLOR, StatCard } from '../components/ui';
import { useTasks } from '../state/TasksContext';

export default function DashboardPage() {
  const user = useCurrentUser();
  const { tasks, loading, userName } = useTasks();
  const navigate = useNavigate();

  // Stats are calculated locally with the SAME function the server's /dashboard/stats uses.
  // No extra request, and the dashboard updates the moment the task store changes.
  const stats = useMemo(() => computeDashboardStats(tasks), [tasks]);

  if (loading && tasks.length === 0) return <p className="muted">Loading…</p>;

  return (
    <>
      <header className="page-header">
        <h2>Dashboard</h2>
        <span className="muted">
          {user.role === 'manager' ? 'All team tasks' : 'Your tasks'} · refreshes every 15 s
        </span>
      </header>

      <div className="stat-grid">
        <StatCard label="Total" value={stats.total} />
        <StatCard label="Pending" value={stats.byStatus.pending} color={STATUS_COLOR.pending} />
        <StatCard label="In progress" value={stats.byStatus.in_progress} color={STATUS_COLOR.in_progress} />
        <StatCard label="Completed" value={stats.byStatus.completed} color={STATUS_COLOR.completed} />
        <StatCard label="Overdue" value={stats.overdue} color="#dc2626" />
        <StatCard label="Completion" value={`${Math.round(stats.completionRate * 100)}%`} />
      </div>

      <section className="card">
        <h3>Task locations</h3>
        <TaskMap
          tasks={tasks}
          onSelect={(task) => navigate(`/tasks/${task.id}`)}
          // Technicians only see their own tasks, so the name would tell them nothing.
          userName={user.role === 'manager' ? userName : undefined}
        />
      </section>

      <div className="card-row">
        <section className="card">
          <h3>Tasks by status</h3>
          <BarChart
            data={TASK_STATUSES.map((s) => ({ label: STATUS_LABEL[s], value: stats.byStatus[s], color: STATUS_COLOR[s] }))}
          />
        </section>
        <section className="card">
          <h3>Tasks by priority</h3>
          <BarChart
            data={TASK_PRIORITIES.map((p) => ({ label: PRIORITY_LABEL[p], value: stats.byPriority[p], color: PRIORITY_COLOR[p] }))}
          />
        </section>
      </div>
    </>
  );
}
