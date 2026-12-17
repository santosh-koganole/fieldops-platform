import { useEffect, useState } from 'react';
import type { AppInfo } from '../../../shared/ipc';

/** A live demo of the security model and both IPC directions, for the interview. */
export default function AboutPage() {
  const [info, setInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    void window.fieldops.getAppInfo().then(setInfo);
  }, []);

  // With nodeIntegration off and sandbox on, Node globals don't exist in the page.
  const globals = window as unknown as { require?: unknown; process?: unknown };

  return (
    <>
      <header className="page-header">
        <h2>About &amp; IPC demo</h2>
      </header>

      <section className="card">
        <h3>Runtime (renderer → main via ipcRenderer.invoke)</h3>
        {info ? (
          <dl className="details">
            <dt>App version</dt>
            <dd>{info.version}</dd>
            <dt>Platform</dt>
            <dd>{info.platform}</dd>
            <dt>Electron</dt>
            <dd>{info.electron}</dd>
            <dt>Chromium</dt>
            <dd>{info.chrome}</dd>
            <dt>Node.js</dt>
            <dd>{info.node}</dd>
            <dt>Token storage</dt>
            <dd>{info.tokenEncryption ? 'Encrypted with OS safeStorage' : 'Encryption unavailable: session not persisted'}</dd>
          </dl>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </section>

      <section className="card">
        <h3>Native notification (renderer → main → OS, click → main → renderer)</h3>
        <p className="muted small">Click the notification: the main process focuses this window and sends it a navigate message.</p>
        <button
          onClick={() =>
            void window.fieldops.notify({ title: 'FieldOps', body: 'Test notification. Click to open task-001.', taskId: 'task-001' })
          }
        >
          Send test notification
        </button>
      </section>

      <section className="card">
        <h3>Renderer security</h3>
        <dl className="details">
          <dt>window.require</dt>
          <dd>{typeof globals.require}</dd>
          <dt>window.process</dt>
          <dd>{typeof globals.process}</dd>
          <dt>window.fieldops</dt>
          <dd>{Object.keys(window.fieldops).join(', ')}</dd>
        </dl>
      </section>
    </>
  );
}
