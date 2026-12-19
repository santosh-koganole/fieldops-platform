import { toApiError } from '@fieldops/api-client';
import { ALLOWED_TRANSITIONS, hasStatusPermission, isOverdue, isTerminalStatus, STATUS_LABEL } from '@fieldops/business-logic';
import type { Task } from '@fieldops/shared-types';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '../auth/AuthContext';
import { api } from '../services/api';
import { useTasks } from '../state/TasksContext';
import { TaskPhotos } from './TaskPhotos';
import { formatDateTime, PriorityPill, STATUS_COLOR, StatusPill } from './ui';

type Notice = { kind: 'info' | 'error'; text: string };

export function TaskDetail({ task }: { task: Task }) {
  const user = useCurrentUser();
  const { users, upsert, userName } = useTasks();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => setNotice(null), [task.id]);

  // Same shared rules as the mobile apps and the server.
  const nextStatuses = ALLOWED_TRANSITIONS[task.status].filter((to) => hasStatusPermission(user, task, to));
  const technicians = users.filter((u) => u.role === 'technician');
  const { latitude, longitude } = task.location;

  async function mutate(action: () => Promise<Task>, success: string) {
    setSaving(true);
    setNotice(null);
    try {
      upsert(await action());
      setNotice({ kind: 'info', text: success });
    } catch (e) {
      const err = toApiError(e);
      if (err.conflict) {
        upsert(err.conflict.serverTask);
        setNotice({ kind: 'error', text: 'Someone else changed this task. Showing the latest version. Please try again.' });
      } else {
        setNotice({ kind: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h2>{task.title}</h2>
      <div className="pill-row">
        <StatusPill status={task.status} />
        <PriorityPill priority={task.priority} />
        {isOverdue(task) && (
          <span className="pill" style={{ background: '#dc2626' }}>
            Overdue
          </span>
        )}
      </div>
      <p>{task.description}</p>

      <dl className="details">
        <dt>Address</dt>
        <dd>{task.location.address}</dd>
        <dt>Location</dt>
        <dd>
          {latitude.toFixed(4)}, {longitude.toFixed(4)}{' '}
          {/* target=_blank is caught by setWindowOpenHandler in main and opened in the system browser */}
          <a href={`https://www.google.com/maps?q=${latitude},${longitude}`} target="_blank" rel="noreferrer">
            Open map
          </a>
        </dd>
        <dt>Due</dt>
        <dd>{formatDateTime(task.dueDate)}</dd>
        <dt>Assignee</dt>
        <dd>{userName(task.assigneeId)}</dd>
        <dt>Version</dt>
        <dd>
          v{task.version} · updated {formatDateTime(task.updatedAt)}
        </dd>
      </dl>

      {notice && <div className={`banner ${notice.kind}`}>{notice.text}</div>}

      {nextStatuses.length > 0 && (
        <>
          <h3>Update status</h3>
          <div className="button-row">
            {nextStatuses.map((to) => (
              <button
                key={to}
                disabled={saving}
                style={{ borderColor: STATUS_COLOR[to] }}
                onClick={() =>
                  void mutate(
                    () => api.tasks.updateStatus(task.id, { status: to, version: task.version }),
                    `Marked as ${STATUS_LABEL[to]}`,
                  )
                }
              >
                {STATUS_LABEL[to]}
              </button>
            ))}
          </div>
        </>
      )}

      {user.role === 'manager' && !isTerminalStatus(task.status) && (
        <>
          <h3>Assign</h3>
          <select
            value={task.assigneeId ?? ''}
            disabled={saving}
            onChange={(e) => {
              const assigneeId = e.target.value || null;
              void mutate(
                () => api.tasks.assign(task.id, { assigneeId, version: task.version }),
                assigneeId ? `Assigned to ${userName(assigneeId)}` : 'Unassigned',
              );
            }}
          >
            <option value="">Unassigned</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </>
      )}

      <TaskPhotos key={task.id} task={task} />
    </div>
  );
}
