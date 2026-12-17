/// <reference types="vite/client" />
import type { DesktopApi } from '../../shared/ipc';

declare global {
  interface Window {
    /** Exposed by the preload script via contextBridge. */
    readonly fieldops: DesktopApi;
  }

  interface ImportMetaEnv {
    readonly VITE_API_URL?: string;
  }
}

export {};
