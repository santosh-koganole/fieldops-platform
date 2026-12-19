import type { StampLocation } from '@fieldops/business-logic';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

const TIMEOUT_MS = 15_000;

/** expo-location has no timeout of its own, and indoors a GPS fix may never arrive. */
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out getting your location')), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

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
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied');
        return null;
      }
      const position = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      const next = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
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
