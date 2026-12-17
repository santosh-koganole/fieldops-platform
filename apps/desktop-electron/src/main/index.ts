import { app, BrowserWindow, shell } from 'electron';
import path from 'node:path';
import { registerIpcHandlers } from './ipc';

const APP_ID = 'com.fieldops.desktop';
const devServerUrl = process.env.ELECTRON_RENDERER_URL; // set by electron-vite in dev

let mainWindow: BrowserWindow | null = null;

function isAppUrl(url: string): boolean {
  return url.startsWith('file://') || (devServerUrl !== undefined && url.startsWith(devServerUrl));
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'FieldOps Desktop',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      // These are Electron's defaults, written out because they are the security model:
      contextIsolation: true, // preload and page run in separate JS worlds
      nodeIntegration: false, // the page cannot require('fs')
      sandbox: true, // the renderer is an OS-sandboxed Chromium process
    },
  });

  win.once('ready-to-show', () => win.show()); // avoids a white flash on startup
  win.on('closed', () => {
    mainWindow = null;
  });

  // Security: content can't open new Electron windows. http(s) links go to the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // Security: the window may only ever show our own app.
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });

  if (!app.isPackaged && devServerUrl) {
    void win.loadURL(devServerUrl); // Vite dev server with HMR
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
  return win;
}

// Single instance: launching again focuses the existing window instead of opening a second app.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  void app.whenReady().then(() => {
    // Windows needs an AppUserModelID for toast notifications. In dev there is no installed shortcut,
    // so Electron's docs recommend using the executable path.
    app.setAppUserModelId(app.isPackaged ? APP_ID : process.execPath);

    registerIpcHandlers(() => mainWindow);
    mainWindow = createWindow();

    // macOS: re-create the window when the dock icon is clicked.
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
