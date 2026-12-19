import type { GeoPoint } from '@fieldops/shared-types';
import { formatCoordinates, formatLocationAge } from './geo';

/**
 * Content of the proof-of-work strip printed on photos: map, address, coordinates, time, weather.
 * Shared, so every app prints the same strip; each app does its own drawing and HTTP.
 *
 * Map, address and weather come from free public services, which receive the photo's coordinates.
 * They are for light use only: production needs a commercial provider.
 */

export interface StampLocation extends GeoPoint {
  /** Radius of uncertainty in metres, if the device reports one. */
  accuracy: number | null;
  /** When the position was measured (ISO-8601). */
  at: string;
}

// ---------- Map ----------
const MAP_ZOOM = 16;
/** Width and height of the map, in map pixels. Equal to the size of one tile. */
export const STAMP_MAP_SIZE = 256;
/** OpenStreetMap's licence requires visible credit. */
export const STAMP_MAP_CREDIT = '© OpenStreetMap';

export interface MapTile {
  url: string;
  /** Position within the map, in map pixels. May be negative: tiles overhang the edges. */
  left: number;
  top: number;
}

/** The tiles covering a STAMP_MAP_SIZE square centred on the point. */
export function stampMapTiles({ latitude, longitude }: GeoPoint): MapTile[] {
  // Web Mercator: position in pixels on the whole-world map at this zoom.
  const size = STAMP_MAP_SIZE;
  const world = size * 2 ** MAP_ZOOM;
  const sin = Math.sin((latitude * Math.PI) / 180);
  const left = ((longitude + 180) / 360) * world - size / 2;
  const top = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world - size / 2;
  const col = Math.floor(left / size);
  const row = Math.floor(top / size);
  // A tile-sized window overlaps at most 2 x 2 tiles.
  return [
    [col, row],
    [col + 1, row],
    [col, row + 1],
    [col + 1, row + 1],
  ].map(([x, y]) => ({
    url: `https://tile.openstreetmap.org/${MAP_ZOOM}/${x}/${y}.png`,
    left: Math.round(x! * size - left),
    top: Math.round(y! * size - top),
  }));
}

// ---------- Address and weather ----------
export interface StampAddress {
  full: string;
  /** e.g. "Bengaluru, Karnataka, India" */
  region: string;
}

export interface StampWeather {
  icon: string;
  celsius: string;
  fahrenheit: string;
}

/** Fetches a URL and returns the parsed JSON. Must reject on HTTP errors and time out by itself. */
export type GetJson = (url: string) => Promise<unknown>;

async function loadAddress({ latitude, longitude }: GeoPoint, getJson: GetJson): Promise<StampAddress | null> {
  const body = (await getJson(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=en`,
  )) as { display_name?: string; address?: Record<string, string> };
  if (!body.display_name) return null;
  const a = body.address ?? {};
  const region = [a.city ?? a.town ?? a.village ?? a.county, a.state, a.country].filter(Boolean).join(', ');
  return { full: body.display_name, region };
}

/** WMO weather codes, as returned by Open-Meteo. */
function weatherIcon(code: number): string {
  if (code === 0) return '☀️';
  if (code <= 2) return '⛅';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code >= 95) return '⛈️';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '❄️';
  return '🌧️';
}

async function loadWeather({ latitude, longitude }: GeoPoint, getJson: GetJson): Promise<StampWeather> {
  const { current } = (await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`,
  )) as { current: { temperature_2m: number; weather_code: number } };
  const celsius = current.temperature_2m;
  return {
    icon: weatherIcon(current.weather_code),
    celsius: `${Math.round(celsius)}°C`,
    fahrenheit: `${Math.round(celsius * 1.8 + 32)}°F`,
  };
}

export interface StampDetails {
  address: StampAddress | null;
  weather: StampWeather | null;
}

/** Never rejects: a slow or failed service must not block the photo, its part is just left out. */
export async function loadStampDetails(location: GeoPoint, getJson: GetJson): Promise<StampDetails> {
  const [address, weather] = await Promise.all([
    loadAddress(location, getJson).catch(() => null),
    loadWeather(location, getJson).catch(() => null),
  ]);
  return { address, weather };
}

// ---------- Text ----------
function formatStampTime(date: Date): string {
  const day = date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const time = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${day} (${weekday})  ${time}`;
}

export interface StampRow {
  text: string;
  /** Font size as a fraction of the strip's height. */
  size: number;
  bold: boolean;
  maxLines: number;
}

export function stampRows(capturedAt: Date, location: StampLocation | null, address: StampAddress | null): StampRow[] {
  const rows: StampRow[] = [];
  if (address?.region) rows.push({ text: address.region, size: 0.12, bold: true, maxLines: 1 });
  if (address) rows.push({ text: address.full, size: 0.085, bold: false, maxLines: 2 });
  const accuracy = location?.accuracy == null ? '' : ` (±${Math.round(location.accuracy)} m)`;
  rows.push({
    text: location ? `Lat, Long: ${formatCoordinates(location)}${accuracy}` : 'Location unavailable',
    size: 0.1,
    bold: false,
    maxLines: 1,
  });
  const age = location && formatLocationAge(capturedAt.toISOString(), location.at);
  if (age) rows.push({ text: `GPS position from ${age}`, size: 0.085, bold: false, maxLines: 1 });
  rows.push({ text: formatStampTime(capturedAt), size: 0.1, bold: false, maxLines: 1 });
  return rows;
}

/** Strip height as a fraction of the photo's shorter edge. */
export const STAMP_HEIGHT = 0.3;
