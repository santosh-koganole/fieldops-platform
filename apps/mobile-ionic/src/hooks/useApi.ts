import { toApiError, type ApiError } from '@fieldops/api-client';
import { useIonViewDidLeave, useIonViewWillEnter } from '@ionic/react';
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

interface ApiState<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
}

/**
 * Minimal data-fetching hook: loading/error state, reload, and protection against out-of-order responses.
 * In production, TanStack Query adds caching, request de-duplication and retries.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<ApiState<T>>({ data: undefined, error: undefined, loading: true });
  const latestRequest = useRef(0);

  // The caller owns deps, like useEffect.
  const load = useCallback(fetcher, deps);

  const reload = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    try {
      const data = await load();
      // Ignore a slow response that arrives after a newer request.
      if (requestId === latestRequest.current) setState({ data, error: undefined, loading: false });
    } catch (e) {
      if (requestId === latestRequest.current) setState((s) => ({ ...s, error: toApiError(e), loading: false }));
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const setData = useCallback((data: T) => setState({ data, error: undefined, loading: false }), []);

  return { ...state, reload, setData };
}

/**
 * Ionic keeps pages mounted in its navigation stack, so useEffect doesn't re-run
 * when you navigate back. This refetches when a page becomes visible again.
 */
export function useReloadOnReturn(reload: () => unknown): void {
  const hasLeft = useRef(false);
  useIonViewDidLeave(() => {
    hasLeft.current = true;
  });
  useIonViewWillEnter(() => {
    if (hasLeft.current) void reload();
  }, [reload]);
}