import { createFieldOpsClient } from '@fieldops/api-client';
import { config } from '../config';
import { preferencesTokenStore } from './tokenStore';

// The auth layer registers this at runtime, so this module doesn't import React state.
let unauthorizedHandler: () => void = () => {};

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

/** One client instance for the whole app. */
export const api = createFieldOpsClient({
  baseURL: config.apiUrl,
  tokenStore: preferencesTokenStore,
  onUnauthorized: () => unauthorizedHandler(),
});