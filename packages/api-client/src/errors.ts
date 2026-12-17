import axios from 'axios';
import type { ApiErrorBody, ApiErrorCode, ConflictDetails } from '@fieldops/shared-types';

/** Server error codes plus failures where no server response arrived. */
export type ClientErrorCode = ApiErrorCode | 'NETWORK_ERROR' | 'TIMEOUT';

export class ApiError extends Error {
  constructor(
    readonly code: ClientErrorCode,
    message: string,
    readonly status: number | null = null,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** No response from the server: the offline queue (Task 6) retries these. */
  get isNetworkError(): boolean {
    return this.code === 'NETWORK_ERROR' || this.code === 'TIMEOUT';
  }

  /** The server's copy of the entity when the write hit a version conflict. */
  get conflict(): ConflictDetails | null {
    return this.code === 'CONFLICT' ? (this.details as ConflictDetails) : null;
  }
}

/** Turns any thrown value into an ApiError. UI code never handles raw axios errors. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError<ApiErrorBody>(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError('TIMEOUT', 'The server took too long to respond');
    }
    if (!error.response) {
      return new ApiError('NETWORK_ERROR', 'Cannot reach the server. Check your connection.');
    }
    const body = error.response.data?.error;
    return new ApiError(
      body?.code ?? 'INTERNAL_ERROR',
      body?.message ?? `Request failed with status ${error.response.status}`,
      error.response.status,
      body?.details,
    );
  }

  return new ApiError('INTERNAL_ERROR', error instanceof Error ? error.message : 'Unknown error');
}