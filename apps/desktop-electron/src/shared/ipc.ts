/**
 * The IPC contract, shared by main, preload and renderer.
 * Channel names live in one place, so a typo is a compile error rather than a silent no-op.
 */
export const IPC = {
  getToken: 'auth:get-token',
  setToken: 'auth:set-token',
  notify: 'app:notify',
  exportCsv: 'tasks:export-csv',
  getAppInfo: 'app:get-info',
  /** main -> renderer (e.g. the user clicked a notification) */
  navigate: 'app:navigate',
} as const;

export interface NotifyRequest {
  title: string;
  body: string;
  /** Clicking the notification opens this task. */
  taskId?: string;
}

export interface ExportResult {
  saved: boolean;
  filePath?: string;
}

export interface AppInfo {
  version: string;
  platform: string;
  electron: string;
  chrome: string;
  node: string;
  tokenEncryption: boolean;
}

/** What the preload script exposes to the renderer as `window.fieldops`. */
export interface DesktopApi {
  getToken(): Promise<string | null>;
  setToken(token: string | null): Promise<void>;
  notify(request: NotifyRequest): Promise<void>;
  exportCsv(fileName: string, csv: string): Promise<ExportResult>;
  getAppInfo(): Promise<AppInfo>;
  /** Subscribe to navigation requests from the main process. Returns an unsubscribe function. */
  onNavigate(listener: (path: string) => void): () => void;
}
