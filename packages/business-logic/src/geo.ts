import type { GeoPoint, TaskAttachment } from '@fieldops/shared-types';

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Great-circle distance between two points (haversine formula), in kilometres.
 * Treats the Earth as a sphere: accurate to ~0.5%, plenty for "how far is the job site".
 * For thousands of points, use a spatial index (PostGIS / geohash) instead of a linear scan.
 */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/** "12.97160, 77.59460": 5 decimals is about 1 m, finer than phone GPS can measure. */
export function formatCoordinates({ latitude, longitude }: GeoPoint): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

/** Photos taken within this distance of the task count as "on site". */
export const ON_SITE_RADIUS_KM = 0.2;

export function isOnSite(capturedAt: GeoPoint, taskLocation: GeoPoint): boolean {
  return haversineKm(capturedAt, taskLocation) <= ON_SITE_RADIUS_KM;
}

/**
 * Without a network a GPS fix can take minutes, so a photo may carry an older position.
 * Returns e.g. "12 min before photo", or null when both were taken within about a minute.
 */
export function formatLocationAge(capturedAt: string, locationAt: string | null | undefined): string | null {
  if (!locationAt) return null;
  const minutes = Math.round((Date.parse(capturedAt) - Date.parse(locationAt)) / 60_000);
  if (Math.abs(minutes) <= 1) return null;
  const gap = Math.abs(minutes);
  const text = gap < 60 ? `${gap} min` : gap < 48 * 60 ? `${Math.round(gap / 60)} h` : `${Math.round(gap / 1440)} days`;
  return `${text} ${minutes > 0 ? 'before' : 'after'} photo`;
}

/** Caption under a photo: "35 m from site ✓ on site". An older position can't prove the photo was taken on site. */
export function describePhotoLocation(
  photo: Pick<TaskAttachment, 'capturedAt' | 'location' | 'locationAt'>,
  taskLocation: GeoPoint,
): string {
  if (!photo.location) return 'No location';
  const distance = `${formatDistance(haversineKm(photo.location, taskLocation))} from site`;
  const age = formatLocationAge(photo.capturedAt, photo.locationAt);
  if (age) return `${distance} · GPS from ${age}`;
  return isOnSite(photo.location, taskLocation) ? `${distance} ✓ on site` : distance;
}
