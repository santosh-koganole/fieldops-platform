import { useEffect, useState } from 'react';
import { watchLocation, type DeviceLocation } from '../services/device';

/**
 * Keeps GPS running while the page is open. Without a network the first fix can take minutes,
 * so starting early means a position is usually ready by the time a photo is taken.
 */
export function useLiveLocation(): DeviceLocation | null {
  const [location, setLocation] = useState<DeviceLocation | null>(null);

  useEffect(() => {
    // No permission or location off: the page works without it, and the photo is marked "No location".
    const stop = watchLocation(setLocation).catch(() => undefined);
    return () => void stop.then((fn) => fn?.());
  }, []);

  return location;
}
