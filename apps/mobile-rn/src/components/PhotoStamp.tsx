import {
  loadStampDetails,
  STAMP_HEIGHT,
  STAMP_MAP_CREDIT,
  STAMP_MAP_SIZE,
  stampMapTiles,
  stampRows,
  type MapTile,
  type StampDetails,
  type StampLocation,
} from '@fieldops/business-logic';
import type { GeoPoint } from '@fieldops/shared-types';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Image, PixelRatio, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import type { CapturedPhoto } from '../services/device';

/**
 * Prints proof-of-work details onto a photo, like the Ionic app's stampPhoto().
 * React Native has no canvas, so the photo and strip are laid out as ordinary views
 * off-screen and then captured as a JPEG.
 */

const LOOKUP_TIMEOUT_MS = 6_000;
const RENDER_TIMEOUT_MS = 10_000;

/** Fetches and reads the body within one time limit. */
async function lookup<T>(url: string, read: (res: Response) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    // OpenStreetMap refuses the HTTP library's default User-Agent: apps must identify themselves.
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'field-photo-stamp/1.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await read(res);
  } finally {
    clearTimeout(timer);
  }
}

function toDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Downloads the map tiles up front, so a missing tile drops the map instead of leaving a hole. */
function loadMap(location: GeoPoint): Promise<MapTile[]> {
  return Promise.all(
    stampMapTiles(location).map(async (tile) => ({
      ...tile,
      url: await lookup(tile.url, async (res) => toDataUri(await res.blob())),
    })),
  );
}

interface Job {
  photo: CapturedPhoto;
  capturedAt: Date;
  location: StampLocation | null;
  map: MapTile[] | null;
  details: StampDetails | null;
  resolve: (base64: string) => void;
  reject: (reason: unknown) => void;
}

/** Render `stampView` anywhere on the screen (it is invisible), then call stamp(). Returns base64 JPEG. */
export function usePhotoStamp() {
  const [job, setJob] = useState<Job | null>(null);
  const last = useRef<Promise<unknown>>(Promise.resolve());

  const stamp = useCallback(async (photo: CapturedPhoto, capturedAt: Date, location: StampLocation | null) => {
    const [map, details] = location
      ? await Promise.all([
          loadMap(location).catch(() => null),
          loadStampDetails(location, (url) => lookup(url, (res) => res.json())),
        ])
      : [null, null];

    const render = () => {
      let timer: ReturnType<typeof setTimeout>;
      return new Promise<string>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Timed out stamping the photo')), RENDER_TIMEOUT_MS);
        setJob({ photo, capturedAt, location, map, details, resolve, reject });
      }).finally(() => {
        clearTimeout(timer);
        setJob(null);
      });
    };
    // There is one off-screen view, so photos taken in quick succession take turns.
    const result = last.current.then(render);
    last.current = result.catch(() => {});
    return result;
  }, []);

  return { stamp, stampView: job && <StampView key={job.photo.uri} job={job} /> };
}

function StampView({ job }: { job: Job }) {
  const { photo, map, details } = job;
  const ref = useRef<ComponentRef<typeof View>>(null);
  const imagesLeft = useRef(1 + (map?.length ?? 0));

  // The capture is in physical pixels, so this produces an image the size of the photo.
  const width = photo.width / PixelRatio.get();
  const height = photo.height / PixelRatio.get();
  const strip = Math.min(width, height) * STAMP_HEIGHT;
  const pad = strip * 0.07;
  const pin = strip * 0.12;
  const mapScale = strip / STAMP_MAP_SIZE;

  function onImageLoad() {
    imagesLeft.current -= 1;
    if (imagesLeft.current > 0) return;
    // Wait two frames so the last image has been drawn.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        captureRef(ref, { format: 'jpg', quality: 0.75, result: 'base64' }).then(job.resolve, job.reject);
      }),
    );
  }
  const image = { onLoad: onImageLoad, onError: () => job.reject(new Error('Could not load the photo')), fadeDuration: 0 };

  return (
    <View style={[local.offscreen, { left: -width - 100 }]} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <View ref={ref} collapsable={false} style={{ width, height, overflow: 'hidden' }}>
        <Image {...image} source={{ uri: photo.uri }} style={{ width, height }} />
        <View style={[local.strip, { height: strip }]}>
          {map && (
            <View style={{ width: strip, height: strip, overflow: 'hidden' }}>
              {map.map((tile) => (
                <Image
                  key={`${tile.left},${tile.top}`}
                  {...image}
                  source={{ uri: tile.url }}
                  style={{
                    position: 'absolute',
                    left: tile.left * mapScale,
                    top: tile.top * mapScale,
                    width: strip,
                    height: strip,
                  }}
                />
              ))}
              {/* Pin: a square with one sharp corner, rotated so that corner marks the exact position. */}
              <View
                style={[
                  local.pin,
                  {
                    width: pin,
                    height: pin,
                    left: (strip - pin) / 2,
                    top: strip / 2 - pin * (0.5 + Math.SQRT1_2),
                    borderRadius: pin / 2,
                    borderBottomRightRadius: 0,
                  },
                ]}
              >
                <View style={{ width: pin * 0.4, height: pin * 0.4, borderRadius: pin * 0.2, backgroundColor: '#fff' }} />
              </View>
              <Text allowFontScaling={false} style={[local.credit, { fontSize: strip * 0.06, paddingHorizontal: pad / 2 }]}>
                {STAMP_MAP_CREDIT}
              </Text>
            </View>
          )}
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: pad }}>
            {stampRows(job.capturedAt, job.location, details?.address ?? null).map((row) => (
              <Text
                key={row.text}
                allowFontScaling={false}
                numberOfLines={row.maxLines}
                adjustsFontSizeToFit={row.maxLines === 1}
                style={{
                  color: '#fff',
                  fontSize: strip * row.size,
                  lineHeight: strip * row.size * 1.45,
                  fontWeight: row.bold ? '700' : '400',
                }}
              >
                {row.text}
              </Text>
            ))}
          </View>
          {details?.weather && (
            <View style={{ width: strip * 0.36, marginRight: pad, alignItems: 'center', justifyContent: 'center' }}>
              <Text allowFontScaling={false} style={{ fontSize: strip * 0.24 }}>
                {details.weather.icon}
              </Text>
              {[details.weather.celsius, details.weather.fahrenheit].map((text) => (
                <Text key={text} allowFontScaling={false} style={{ color: '#fff', fontSize: strip * 0.12 }}>
                  {text}
                </Text>
              ))}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  offscreen: { position: 'absolute', top: 0 },
  strip: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.6)' },
  pin: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dc2626',
    transform: [{ rotate: '45deg' }],
  },
  credit: { position: 'absolute', left: 0, bottom: 0, color: '#111', backgroundColor: 'rgba(255,255,255,0.8)' },
});
