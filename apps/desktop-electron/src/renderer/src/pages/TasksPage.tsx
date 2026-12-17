import { filterTasks, isOverdue, PRIORITY_LABEL, STATUS_LABEL, tasksToCsv } from '@fieldops/business-logic';
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from '@fieldops/shared-types';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TaskDetail } from '../components/TaskDetail';
import { formatDateTime, PriorityPill, StatusPill } from '../components/ui';
import { useTasks } from '../state/TasksContext';

/** Master-detail layout: a desktop pattern. The URL (/tasks/:id) holds the selection, so notifications can deep-link. */
export default function TasksPage() {
  const { id: selectedId } = useParams();
  const navigate = useNavigate();
  const { tasks, loading, refresh, userName } = useTasks();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TaskStatus | ''>('');
  const [priority, setPriority] = useState<TaskPriority | ''>('');
  const [message, setMessage] = useState<string | null>(null);

  const visible = useMemo(
    () => filterTasks(tasks, { search, status: status || undefined, priority: priority || undefined }),
    [tasks, search, status, priority],
  );
  const selected = tasks.find((t) => t.id === selectedId);

  async function exportCsv() {
    const fileName = `fieldops-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
    // Renderer builds the CSV (shared pure function); main process owns the file system.
    const result = await window.fieldops.exportCsv(fileName, tasksToCsv(visible));
    setMessage(result.saved ? `Exported ${visible.length} tasks to ${result.filePath}` : 'Export cancelled');
  }

  return (
    <div className="split">
      <section>
        <header className="page-header">
          <h2>Tasks</h2>
          <div className="toolbar">
            <input type="search" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus | '')}>
              <option value="">All statuses</option>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority | '')}>
              <option value="">All priorities</option>
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <button onClick={() => void refresh()}>Refresh</button>
            <button onClick={() => void exportCsv()} disabled={visible.length === 0}>
              Export CSV
            </button>
          </div>
        </header>

        {message && <div className="banner">{message}</div>}

        {loading && tasks.length === 0 ? (
          <p className="muted">Loading…</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Assignee</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((task) => (
                <tr
                  key={task.id}
                  tabIndex={0}
                  className={task.id === selectedId ? 'selected' : undefined}
                  onClick={() => navigate(`/tasks/${task.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && navigate(`/tasks/${task.id}`)}
                >
                  <td>
                    <div>{task.title}</div>
                    <div className="muted small">{task.location.address}</div>
                  </td>
                  <td>
                    <StatusPill status={task.status} />
                  </td>
                  <td>
                    <PriorityPill priority={task.priority} />
                  </td>
                  <td>{userName(task.assigneeId)}</td>
                  <td className={isOverdue(task) ? 'overdue' : undefined}>{formatDateTime(task.dueDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && visible.length === 0 && <p className="muted">No tasks match these filters.</p>}
      </section>

      <aside className="detail-pane">
        {selected ? <TaskDetail task={selected} /> : <p className="muted">Select a task to see its details.</p>}
      </aside>
    </div>
  );
}
