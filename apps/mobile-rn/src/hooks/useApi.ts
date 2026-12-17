import { toApiError, type ApiError } from '@fieldops/api-client';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

interface ApiState<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
}

/** Same hook as the Ionic app: loading/error state, reload, and protection against out-of-order responses. */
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
 * A native stack keeps earlier screens mounted, so going back doesn't re-run useEffect.
 * React Navigation's equivalent of Ionic's useIonViewWillEnter: refetch when the screen regains focus.
 */
export function useReloadOnFocus(reload: () => unknown): void {
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false; // useApi already loaded on mount
        return;
      }
      void reload();
    }, [reload]),
  );
}
