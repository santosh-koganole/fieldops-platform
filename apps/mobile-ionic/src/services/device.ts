import { Camera } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { Geolocation, type Position } from '@capacitor/geolocation';
import { Network } from '@capacitor/network';
import type { GeoPoint } from '@fieldops/shared-types';

/**
 * Adapter over the native plugins. Pages call these functions, never the plugins directly,
 * so permission handling, error wording and image processing live in one place
 * (and a React Native app would implement the same two functions with Expo modules).
 */

export interface DeviceLocation extends GeoPoint {
  /** Radius of uncertainty, in metres. */
  accuracy: number;
  /** When the position was measured (ISO-8601). */
  at: string;
}

export class DeviceError extends Error {}

let lastFix: DeviceLocation | null = null;

/** The most recent position seen since the app started, however old. */
export const getLastFix = () => lastFix;

function toFix({ coords, timestamp }: Position): DeviceLocation {
  lastFix = {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    at: new Date(timestamp).toISOString(),
  };
  return lastFix;
}

async function ensureLocationPermission(): Promise<void> {
  // On the web, the browser shows its own prompt and requestPermissions() is not implemented.
  if (Capacitor.isNativePlatform()) {
    let status = await Geolocation.checkPermissions();
    if (status.location !== 'granted' && status.coarseLocation !== 'granted') {
      status = await Geolocation.requestPermissions();
    }
    if (status.location !== 'granted' && status.coarseLocation !== 'granted') {
      throw new DeviceError('Location permission denied. Enable it in Settings > Apps > FieldOps > Permissions.');
    }
  }
}

/** Reports every new position until the returned function is called. */
export async function watchLocation(onFix: (fix: DeviceLocation) => void): Promise<() => void> {
  await ensureLocationPermission();
  const id = await Geolocation.watchPosition(
    { enableHighAccuracy: true, timeout: OFFLINE_FIX_TIMEOUT_MS, interval: 5_000 },
    (position) => position && onFix(toFix(position)),
  );
  return () => void Geolocation.clearWatch({ id });
}

const FIX_TIMEOUT_MS = 15_000;
/** GPS needs no network, but without one the phone can't download satellite positions and takes much longer. */
const OFFLINE_FIX_TIMEOUT_MS = 60_000;
const RECENT_FIX_MS = 30_000;
const GOOD_ACCURACY_M = 50;

/**
 * The position for a photo just taken. Never fails: returns a fresh fix, else the last known one
 * (its age is stored and shown), else null.
 */
export async function getPhotoLocation(): Promise<DeviceLocation | null> {
  if (lastFix && lastFix.accuracy <= GOOD_ACCURACY_M && Date.now() - Date.parse(lastFix.at) < RECENT_FIX_MS) {
    return lastFix;
  }
  try {
    const { connected } = await Network.getStatus();
    return await getCurrentLocation(0, connected ? FIX_TIMEOUT_MS : OFFLINE_FIX_TIMEOUT_MS);
  } catch {
    return lastFix;
  }
}

/** By default a fix up to a minute old is fine and returns instantly. Pass 0 to force a new reading. */
export async function getCurrentLocation(maximumAge = 60_000, timeout = FIX_TIMEOUT_MS): Promise<DeviceLocation> {
  await ensureLocationPermission();
  try {
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout,
      maximumAge,
    });
    return toFix(position);
  } catch (e) {
    // Browsers reject with a GeolocationPositionError, which has a message but is not an Error.
    const message = (e as { message?: string } | null)?.message || String(e);
    throw new DeviceError(
      /location services|disabled/i.test(message)
        ? 'Location is turned off on this device.'
        : `Could not get your location: ${message}`,
    );
  }
}

export interface CapturedPhoto {
  mimeType: 'image/jpeg';
  dataBase64: string;
}

const MAX_PHOTO_EDGE = 1280;

/**
 * Opens the camera and returns the photo, scaled down, or null if the user cancels.
 * Encode it with toJpeg() once any stamping is done, so it is compressed only once.
 * Android uses the system camera app (an intent), so the app needs no CAMERA permission.
 */
export async function capturePhoto(): Promise<HTMLCanvasElement | null> {
  let webPath: string | undefined;
  try {
    const result = await Camera.takePhoto({
      quality: 70,
      targetWidth: MAX_PHOTO_EDGE,
      targetHeight: MAX_PHOTO_EDGE,
      correctOrientation: true,
    });
    webPath = result.webPath;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(message)) return null;
    throw new DeviceError(`Camera failed: ${message}`);
  }
  if (!webPath) throw new DeviceError('The camera returned no image.');

  // Resize again in JS: the web implementation ignores targetWidth/targetHeight,
  // and a phone photo can be 5+ MB. ~150-300 KB is enough proof of work.
  const blob = await (await fetch(webPath)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export function toJpeg(canvas: HTMLCanvasElement): CapturedPhoto {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
  return { mimeType: 'image/jpeg', dataBase64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
}
