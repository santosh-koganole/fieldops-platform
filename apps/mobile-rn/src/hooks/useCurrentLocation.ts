import type { GeoPoint } from '@fieldops/shared-types';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

/**
 * expo-location version of the Ionic app's hook (which wrapped @capacitor/geolocation).
 * Same shape, so screens look alike in both apps.
 */
export function useCurrentLocation() {
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async () => {
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied');
        return null;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const next = { latitude: position.coords.latitude, longitude: position.coords.longitude };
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
