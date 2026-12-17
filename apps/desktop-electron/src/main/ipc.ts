import { app, BrowserWindow, dialog, ipcMain, Notification, safeStorage } from 'electron';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { IPC, type AppInfo, type ExportResult, type NotifyRequest } from '../shared/ipc';

const tokenFile = () => path.join(app.getPath('userData'), 'session.bin');

/** Accept IPC only from our own app (file:// in production, the Vite dev server in dev). */
function assertTrustedSender(event: Electron.IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? '';
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  const trusted = url.startsWith('file://') || (devUrl !== undefined && url.startsWith(devUrl));
  if (!trusted) throw new Error(`Blocked IPC from untrusted origin: ${url}`);
}

/** Never trust renderer input: validate shape and size like an HTTP API. */
function parseNotifyRequest(value: unknown): NotifyRequest {
  const v = (value ?? {}) as Record<string, unknown>;
  if (typeof v.title !== 'string' || typeof v.body !== 'string') throw new Error('Invalid notification request');
  return {
    title: v.title.slice(0, 120),
    body: v.body.slice(0, 300),
    taskId: typeof v.taskId === 'string' ? v.taskId : undefined,
  };
}

// A Notification object can be garbage-collected before it is clicked, losing the click handler.
// Keep a reference until it is clicked or closed.
const activeNotifications = new Set<Notification>();

export function registerIpcHandlers(getWindow: () => BrowserWindow | null): void {
  // ---------- Secure token storage (the TokenStore adapter for Electron) ----------
  ipcMain.handle(IPC.getToken, async (event) => {
    assertTrustedSender(event);
    if (!safeStorage.isEncryptionAvailable()) return null;
    try {
      return safeStorage.decryptString(await readFile(tokenFile()));
    } catch {
      return null; // no saved session yet
    }
  });

  ipcMain.handle(IPC.setToken, async (event, token: unknown) => {
    assertTrustedSender(event);
    if (token === null) {
      await rm(tokenFile(), { force: true });
      return;
    }
    if (typeof token !== 'string' || token.length > 4096) throw new Error('Invalid token');
    // Never write a plaintext token. If OS encryption is unavailable, the session lasts until the app closes.
    if (!safeStorage.isEncryptionAvailable()) return;
    await mkdir(path.dirname(tokenFile()), { recursive: true });
    await writeFile(tokenFile(), safeStorage.encryptString(token));
  });

  // ---------- Native notifications ----------
  ipcMain.handle(IPC.notify, (event, request: unknown) => {
    assertTrustedSender(event);
    const { title, body, taskId } = parseNotifyRequest(request);
    if (!Notification.isSupported()) return;

    const notification = new Notification({ title, body });
    activeNotifications.add(notification);
    notification.on('click', () => {
      activeNotifications.delete(notification);
      const win = getWindow();
      if (!win) return;
      if (win.isMinimized()) win.restore();
      win.focus();
      // main -> renderer: open the task the notification is about.
      if (taskId) win.webContents.send(IPC.navigate, `/tasks/${encodeURIComponent(taskId)}`);
    });
    notification.on('close', () => activeNotifications.delete(notification));
    notification.show();
  });

  // ---------- File system: export through a native Save dialog ----------
  ipcMain.handle(IPC.exportCsv, async (event, fileName: unknown, csv: unknown): Promise<ExportResult> => {
    assertTrustedSender(event);
    if (typeof fileName !== 'string' || typeof csv !== 'string' || csv.length > 10_000_000) {
      throw new Error('Invalid export request');
    }
    // The renderer only suggests a name. The user picks the location, so the page can't
    // write arbitrary paths. basename() strips any "..\..\" from the suggestion.
    const options = {
      title: 'Export tasks',
      defaultPath: path.join(app.getPath('documents'), path.basename(fileName)),
      filters: [{ name: 'CSV files', extensions: ['csv'] }],
    };
    const win = getWindow();
    const { canceled, filePath } = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (canceled || !filePath) return { saved: false };

    // A UTF-8 BOM so Excel shows non-ASCII characters correctly.
    await writeFile(filePath, `﻿${csv}`, 'utf8');
    return { saved: true, filePath };
  });

  // ---------- App info ----------
  ipcMain.handle(IPC.getAppInfo, (event): AppInfo => {
    assertTrustedSender(event);
    return {
      version: app.getVersion(),
      platform: `${process.platform} ${process.arch}`,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      tokenEncryption: safeStorage.isEncryptionAvailable(),
    };
  });
}
