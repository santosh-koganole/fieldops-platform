import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type DesktopApi } from '../shared/ipc';

/**
 * The preload script runs in an isolated context with access to a small set of Electron APIs.
 * It exposes a narrow, purpose-built API: never ipcRenderer itself, or the page
 * could send any message on any channel.
 */
const api: DesktopApi = {
  getToken: () => ipcRenderer.invoke(IPC.getToken),
  setToken: (token) => ipcRenderer.invoke(IPC.setToken, token),
  notify: (request) => ipcRenderer.invoke(IPC.notify, request),
  exportCsv: (fileName, csv) => ipcRenderer.invoke(IPC.exportCsv, fileName, csv),
  getAppInfo: () => ipcRenderer.invoke(IPC.getAppInfo),
  onNavigate: (listener) => {
    // Wrap the listener so the renderer never receives the raw IpcRendererEvent (it exposes `sender`).
    const handler = (_event: Electron.IpcRendererEvent, path: string) => listener(path);
    ipcRenderer.on(IPC.navigate, handler);
    return () => {
      ipcRenderer.removeListener(IPC.navigate, handler);
    };
  },
};

contextBridge.exposeInMainWorld('fieldops', api);
