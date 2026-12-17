import { createFieldOpsClient } from '@fieldops/api-client';
import { config } from '../config';
import { ipcTokenStore } from './tokenStore';

let unauthorizedHandler: () => void = () => {};

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

/** The same shared client as the mobile apps; only the TokenStore adapter differs. */
export const api = createFieldOpsClient({
  baseURL: config.apiUrl,
  tokenStore: ipcTokenStore,
  onUnauthorized: () => unauthorizedHandler(),
});
