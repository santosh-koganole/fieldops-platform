import { createFieldOpsClient } from '@fieldops/api-client';
import { config } from '../config';
import { secureTokenStore } from './tokenStore';

// The auth layer registers this at runtime, so this module doesn't import React state.
let unauthorizedHandler: () => void = () => {};

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

/** The same shared client as the Ionic and Electron apps; only the TokenStore differs. */
export const api = createFieldOpsClient({
  baseURL: config.apiUrl,
  tokenStore: secureTokenStore,
  onUnauthorized: () => unauthorizedHandler(),
});
