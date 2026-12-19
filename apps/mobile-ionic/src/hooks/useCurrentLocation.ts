import { useCallback, useEffect, useState } from 'react';
import { getCurrentLocation, type DeviceLocation } from '../services/device';

/** One-shot location fix on mount, plus locate() to refresh. Use watchPosition for live tracking. */
export function useCurrentLocation(auto = true) {
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const locate = useCallback(async (maximumAge?: number) => {
    setLoading(true);
    setError(null);
    try {
      const next = await getCurrentLocation(maximumAge);
      setLocation(next);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auto) void locate();
  }, [auto, locate]);

  return { location, error, loading, locate };
}
