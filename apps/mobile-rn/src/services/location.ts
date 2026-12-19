import type { StampLocation } from '@fieldops/business-logic';
import * as Location from 'expo-location';
import * as Network from 'expo-network';

/** Adapter over expo-location: permission, timeouts and the last known position in one place. */

const FIX_TIMEOUT_MS = 15_000;
/** GPS needs no network, but without one the phone can't download satellite positions and takes much longer. */
const OFFLINE_FIX_TIMEOUT_MS = 60_000;
const RECENT_FIX_MS = 30_000;
const GOOD_ACCURACY_M = 50;

let lastFix: StampLocation | null = null;

/** The most recent position seen since the app started, however old. */
export const getLastFix = () => lastFix;

function toFix({ coords, timestamp }: Location.LocationObject): StampLocation {
  lastFix = {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    at: new Date(timestamp).toISOString(),
  };
  return lastFix;
}

async function ensurePermission(): Promise<void> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location permission denied');
}

/** expo-location has no timeout of its own, and indoors a GPS fix may never arrive. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out getting your location')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function getCurrentLocation(timeout = FIX_TIMEOUT_MS): Promise<StampLocation> {
  await ensurePermission();
  return toFix(await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), timeout));
}

/** Reports every new position until the returned function is called. */
export async function watchLocation(onFix: (fix: StampLocation) => void): Promise<() => void> {
  await ensurePermission();
  const subscription = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, timeInterval: 5_000, distanceInterval: 0 },
    (position) => onFix(toFix(position)),
  );
  return () => subscription.remove();
}

/**
 * The position for a photo just taken. Never fails: returns a fresh fix, else the last known one
 * (its age is stored and shown), else null.
 */
export async function getPhotoLocation(): Promise<StampLocation | null> {
  if (lastFix && (lastFix.accuracy ?? Infinity) <= GOOD_ACCURACY_M && Date.now() - Date.parse(lastFix.at) < RECENT_FIX_MS) {
    return lastFix;
  }
  try {
    const { isConnected } = await Network.getNetworkStateAsync();
    return await getCurrentLocation(isConnected ? FIX_TIMEOUT_MS : OFFLINE_FIX_TIMEOUT_MS);
  } catch {
    return lastFix;
  }
}
