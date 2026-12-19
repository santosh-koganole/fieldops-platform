import type { GeoPoint } from '@fieldops/shared-types';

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
