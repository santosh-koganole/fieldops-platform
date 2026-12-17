import { toApiError } from '@fieldops/api-client';
import { PRIORITY_LABEL } from '@fieldops/business-logic';
import { TASK_PRIORITIES, type TaskPriority } from '@fieldops/shared-types';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useCurrentUser } from '../auth/AuthContext';
import { api } from '../services/api';
import { useTasks } from '../state/TasksContext';

/** Tomorrow at the current time, in the format <input type="datetime-local"> expects (local time). */
function defaultDueDate(): string {
  const d = new Date(Date.now() + 86_400_000);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const EMPTY_FORM = {
  title: '',
  description: '',
  priority: 'medium',
  assigneeId: '',
  address: '',
  latitude: '12.9716', // Bengaluru city centre
  longitude: '77.5946',
  dueDate: defaultDueDate(),
};

type FormState = typeof EMPTY_FORM;

export default function NewTaskPage() {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const { users, upsert } = useTasks();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (user.role !== 'manager') return <Navigate to="/tasks" replace />;

  const field =
    (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const task = await api.tasks.create({
        title: form.title,
        description: form.description,
        priority: form.priority as TaskPriority,
        assigneeId: form.assigneeId || null,
        dueDate: new Date(form.dueDate).toISOString(),
        location: { address: form.address, latitude: Number(form.latitude), longitude: Number(form.longitude) },
      });
      upsert(task);
      navigate(`/tasks/${task.id}`);
    } catch (e) {
      setError(toApiError(e).message); // server validation messages are shown as-is
      setSaving(false);
    }
  }

  return (
    <>
      <header className="page-header">
        <h2>New task</h2>
      </header>
      <form className="form card" onSubmit={handleSubmit}>
        <label>
          Title
          <input required maxLength={200} value={form.title} onChange={field('title')} />
        </label>
        <label>
          Description
          <textarea rows={3} value={form.description} onChange={field('description')} />
        </label>
        <div className="form-row">
          <label>
            Priority
            <select value={form.priority} onChange={field('priority')}>
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Assign to
            <select value={form.assigneeId} onChange={field('assigneeId')}>
              <option value="">Unassigned</option>
              {users
                .filter((u) => u.role === 'technician')
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <label>
          Address
          <input required value={form.address} onChange={field('address')} placeholder="e.g. Brigade Road, Bengaluru" />
        </label>
        <div className="form-row">
          <label>
            Latitude
            <input required type="number" step="any" min={-90} max={90} value={form.latitude} onChange={field('latitude')} />
          </label>
          <label>
            Longitude
            <input required type="number" step="any" min={-180} max={180} value={form.longitude} onChange={field('longitude')} />
          </label>
        </div>
        <label>
          Due
          <input required type="datetime-local" value={form.dueDate} onChange={field('dueDate')} />
        </label>
        {error && <div className="banner error">{error}</div>}
        <div className="button-row">
          <button className="primary" type="submit" disabled={saving}>
            {saving ? 'Creating…' : 'Create task'}
          </button>
          <button type="button" onClick={() => navigate('/tasks')}>
            Cancel
          </button>
        </div>
      </form>
    </>
  );
}
