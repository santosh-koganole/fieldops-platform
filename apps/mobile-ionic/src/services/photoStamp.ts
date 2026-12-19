import {
  loadStampDetails,
  STAMP_HEIGHT,
  STAMP_MAP_CREDIT,
  STAMP_MAP_SIZE,
  stampMapTiles,
  stampRows,
} from '@fieldops/business-logic';
import type { GeoPoint } from '@fieldops/shared-types';
import type { DeviceLocation } from './device';

/**
 * Prints proof-of-work details (map, address, coordinates, time, weather) onto a photo,
 * in a strip along its bottom edge. The content is shared with the React Native app.
 */

const LOOKUP_TIMEOUT_MS = 6_000;

async function lookup(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

/** A map centred on the point. */
async function loadMap(location: GeoPoint): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = STAMP_MAP_SIZE;
  const ctx = canvas.getContext('2d')!;
  await Promise.all(
    stampMapTiles(location).map(async ({ url, left, top }) => {
      const tile = await createImageBitmap(await (await lookup(url)).blob());
      ctx.drawImage(tile, left, top);
      tile.close();
    }),
  );
  return canvas;
}

/** Splits text into at most maxLines lines, ending with "…" if it doesn't fit. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(next).width <= maxWidth) {
      line = next;
    } else if (lines.length === maxLines - 1) {
      line += '…';
      break;
    } else {
      lines.push(line);
      line = word;
    }
  }
  return [...lines, line];
}

/** Draws the strip onto the photo, in place. */
export async function stampPhoto(photo: HTMLCanvasElement, capturedAt: Date, location: DeviceLocation | null) {
  const [map, details] = location
    ? await Promise.all([
        loadMap(location).catch(() => null),
        loadStampDetails(location, async (url) => (await lookup(url)).json()),
      ])
    : [null, null];
  const weather = details?.weather;

  const ctx = photo.getContext('2d')!;
  const { width, height } = photo;
  const strip = Math.round(Math.min(width, height) * STAMP_HEIGHT);
  const top = height - strip;
  const pad = Math.round(strip * 0.07);
  const font = (size: number, weight = 400) => `${weight} ${Math.round(strip * size)}px sans-serif`;

  ctx.save();
  ctx.fillStyle = 'rgb(0 0 0 / 0.6)';
  ctx.fillRect(0, top, width, strip);

  let textLeft = pad;
  if (map) {
    ctx.drawImage(map, 0, top, strip, strip);
    // Pin: its tip marks the exact position.
    const x = strip / 2;
    const y = top + strip / 2;
    const r = strip * 0.06;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(x, y - r * 2, r, Math.PI * 0.85, Math.PI * 0.15);
    ctx.lineTo(x, y);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y - r * 2, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = font(0.06);
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgb(255 255 255 / 0.8)';
    ctx.fillRect(0, height - strip * 0.09, ctx.measureText(STAMP_MAP_CREDIT).width + pad, strip * 0.09);
    ctx.fillStyle = '#111';
    ctx.fillText(STAMP_MAP_CREDIT, pad / 2, height - strip * 0.01);
    textLeft = strip + pad;
  }

  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'top';
  let textRight = width - pad;
  if (weather) {
    const column = strip * 0.36;
    const centre = width - pad - column / 2;
    ctx.textAlign = 'center';
    ctx.font = font(0.24);
    ctx.fillText(weather.icon, centre, top + strip * 0.14);
    ctx.font = font(0.12);
    ctx.fillText(weather.celsius, centre, top + strip * 0.52);
    ctx.fillText(weather.fahrenheit, centre, top + strip * 0.7);
    ctx.textAlign = 'left';
    textRight -= column + pad;
  }

  const textWidth = textRight - textLeft;
  const rows = stampRows(capturedAt, location, details?.address ?? null);
  const lines = rows.flatMap(({ text, size, bold, maxLines }) => {
    const weight = bold ? 700 : 400;
    ctx.font = font(size, weight);
    return wrap(ctx, text, textWidth, maxLines).map((line) => ({ line, size, weight }));
  });
  const LINE_HEIGHT = 1.45;
  let y = top + (strip - lines.reduce((sum, l) => sum + l.size * LINE_HEIGHT * strip, 0)) / 2;
  for (const { line, size, weight } of lines) {
    ctx.font = font(size, weight);
    ctx.fillText(line, textLeft, y, textWidth); // maxWidth squeezes a line that is still too long
    y += size * LINE_HEIGHT * strip;
  }
  ctx.restore();
}
