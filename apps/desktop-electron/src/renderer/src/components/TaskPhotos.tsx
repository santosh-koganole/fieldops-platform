import { formatCoordinates, formatDistance, haversineKm, isOnSite } from '@fieldops/business-logic';
import type { Task, TaskAttachment } from '@fieldops/shared-types';
import { useEffect, useRef, useState } from 'react';
import { config } from '../config';
import { useTasks } from '../state/TasksContext';
import { formatDateTime } from './ui';

/** Read-only: photos are proof of work, taken in the mobile apps. */
export function TaskPhotos({ task }: { task: Task }) {
  const [open, setOpen] = useState<TaskAttachment | null>(null);

  return (
    <>
      <h3>Photos ({task.attachments.length})</h3>
      {task.attachments.length === 0 && <p className="muted">No photos yet. They are taken in the mobile app.</p>}
      <div className="photo-grid">
        {task.attachments.map((photo) => (
          <figure key={photo.id}>
            <button title="View larger" onClick={() => setOpen(photo)}>
              <img src={config.serverOrigin + photo.url} alt={photo.note ?? 'Task photo'} loading="lazy" />
            </button>
            <PhotoCaption photo={photo} task={task} />
          </figure>
        ))}
      </div>
      {open && <PhotoDialog photo={open} task={task} onClose={() => setOpen(null)} />}
    </>
  );
}

function PhotoCaption({ photo, task }: { photo: TaskAttachment; task: Task }) {
  const { userName } = useTasks();
  return (
    <figcaption className="muted small">
      {formatDateTime(photo.capturedAt)} · {userName(photo.capturedBy)}
      <br />
      {photo.location ? (
        <>
          {formatCoordinates(photo.location)}
          <br />
          {formatDistance(haversineKm(photo.location, task.location))} from site
          {isOnSite(photo.location, task.location) && ' ✓ on site'}
        </>
      ) : (
        'No location'
      )}
    </figcaption>
  );
}

function PhotoDialog({ photo, task, onClose }: { photo: TaskAttachment; task: Task; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []); // modal: Esc closes it, focus stays inside

  return (
    // A click on the dialog element itself is a click on the backdrop.
    <dialog ref={ref} className="photo-dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <figure>
        <img src={config.serverOrigin + photo.url} alt={photo.note ?? 'Task photo'} />
        <div className="photo-dialog-footer">
          <PhotoCaption photo={photo} task={task} />
          <button onClick={onClose}>Close</button>
        </div>
      </figure>
    </dialog>
  );
}
