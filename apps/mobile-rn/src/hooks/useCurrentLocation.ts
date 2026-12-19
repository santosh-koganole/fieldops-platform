import type { StampLocation } from '@fieldops/business-logic';
import { useCallback, useEffect, useState } from 'react';
import { getCurrentLocation, watchLocation } from '../services/location';

/**
 * expo-location version of the Ionic app's hook (which wrapped @capacitor/geolocation).
 * Same shape, so screens look alike in both apps.
 */
export function useCurrentLocation() {
  const [location, setLocation] = useState<StampLocation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async () => {
    setError(null);
    try {
      const next = await getCurrentLocation();
      setLocation(next);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, []);

  useEffect(() => {
    void locate();
  }, [locate]);

  return { location, error, locate };
}

/**
 * Keeps GPS running while the screen is open. Without a network the first fix can take minutes,
 * so starting early means a position is usually ready by the time a photo is taken.
 */
export function useLiveLocation(): StampLocation | null {
  const [location, setLocation] = useState<StampLocation | null>(null);

  useEffect(() => {
    // No permission or location off: the screen works without it, and the photo is marked "No location".
    const stop = watchLocation(setLocation).catch(() => undefined);
    return () => void stop.then((fn) => fn?.());
  }, []);

  return location;
}
