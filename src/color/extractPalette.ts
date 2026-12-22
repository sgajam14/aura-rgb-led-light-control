import * as FileSystem from 'expo-file-system';
import { decode as decodeJpeg } from 'jpeg-js';
import MMCQ from '@vibrant/quantizer-mmcq';
import DefaultGenerator from '@vibrant/generator-default';
import { toByteArray } from 'base64-js';
import { RGB } from '../ble/protocol';
import { hsvToRgb, rgbToHsv } from './convert';

/**
 * node-vibrant's default entry point needs a DOM canvas to rasterize images, so
 * it can't run under React Native as-is. Instead we decode the JPEG ourselves
 * and hand raw pixels to the same MMCQ quantizer + palette generator that
 * node-vibrant uses internally — identical output, no canvas.
 */

export type Swatch = { rgb: RGB; population: number };

export type Palette = {
  /** All swatches the art produced, so selection can weigh dominance. */
  swatches: Swatch[];
};

export type PalettePreference = 'vibrant' | 'muted';

const cache = new Map<string, Palette>();

async function loadPixels(url: string): Promise<Uint8ClampedArray> {
  const target = `${FileSystem.cacheDirectory}art-${Date.now()}.jpg`;
  // FOREGROUND session: expo-file-system defaults to an iOS *background*
  // URLSession, and iOS treats background-session transfers started while the
  // app is backgrounded as discretionary, deferring them indefinitely. That
  // stalled Spotify sync whenever Aura wasn't on screen. The silent keep-alive
  // loop keeps the app running, so a plain foreground session completes.
  const { uri } = await FileSystem.downloadAsync(url, target, {
    sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
  });
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  await FileSystem.deleteAsync(uri, { idempotent: true });

  const raw = decodeJpeg(toByteArray(b64), { useTArray: true });
  return new Uint8ClampedArray(raw.data.buffer, raw.data.byteOffset, raw.data.length);
}

/** Extracts a Vibrant palette from an album art URL. Cached by URL. */
export async function extractPalette(url: string): Promise<Palette> {
  const hit = cache.get(url);
  if (hit) return hit;

  const pixels = await loadPixels(url);
  const swatches = MMCQ(pixels, { colorCount: 64, quality: 5 } as never);
  const generated = DefaultGenerator(swatches);

  const palette: Palette = { swatches: [] };
  for (const swatch of Object.values(generated)) {
    if (!swatch) continue;
    const s = swatch as { rgb: number[]; population?: number; getPopulation?: () => number };
    const [r, g, b] = s.rgb;
    const population =
      typeof s.getPopulation === 'function' ? s.getPopulation() : s.population ?? 1;
    palette.swatches.push({ rgb: { r, g, b }, population });
  }

  cache.set(url, palette);
  return palette;
}

/**
 * Picks the swatch to send to the strip. Falls back through progressively
 * lighter swatches when the preferred one is too dark to be visible.
 */
/**
 * Picks the swatch to send to the strip — Tesla "Light Sync" style: the most
 * prominent BRIGHT color in the art.
 *
 * The strip only renders rim colors well, so hue is what matters. We score each
 * real color by how much of the cover it fills (prominence) AND how bright it is
 * — a big dark maroon loses to a smaller vivid red, but a tiny bright speck
 * loses to a large strong color. The winner's hue is snapped to the rim.
 *
 * Greys/blacks/whites are dropped first: they have no hue for the strip to show.
 * "vibrant" vs "muted" nudges the brightness weight — vibrant favors the
 * brighter prominent color, muted the deeper one — but both pick "on the art".
 */

// Below these a swatch is grey/black/white — no real hue to snap to the rim.
const MIN_COLOR_SAT = 0.25;
const MIN_COLOR_VAL = 0.15;

function isColorful(rgb: RGB): boolean {
  const { s, v } = rgbToHsv(rgb);
  return s >= MIN_COLOR_SAT && v >= MIN_COLOR_VAL;
}

export function chooseColor(palette: Palette, preference: PalettePreference): RGB {
  const all = palette.swatches.filter((s) => s.population > 0);
  if (all.length === 0) return { r: 255, g: 255, b: 255 };

  const colorful = all.filter((s) => isColorful(s.rgb));
  if (colorful.length === 0) return { r: 255, g: 255, b: 255 };
  if (colorful.length === 1) return makeVisible(colorful[0].rgb);

  const maxPop = Math.max(...colorful.map((s) => s.population));

  const score = (s: { rgb: RGB; population: number }) => {
    const prominence = s.population / maxPop; // 0..1, share of the frame
    const { v, s: sat } = rgbToHsv(s.rgb);
    // Vibrant rewards brightness; muted rewards depth (darker). Saturation is a
    // mild bonus either way — a purer color reads better on the strip.
    const brightness = preference === 'muted' ? 1 - v : v;
    return prominence * (0.55 + 0.45 * brightness) * (0.7 + 0.3 * sat);
  };

  const picked = colorful.reduce((best, s) => (score(s) > score(best) ? s : best));
  return makeVisible(picked.rgb);
}

/**
 * Snaps a color to the outer rim of the color wheel: hue kept exactly, but
 * saturation and value forced to max. That rim is the ONLY place these cheap
 * strips render faithfully — at 100% drive an "inside" color (partial
 * saturation/value) can't be shown, so the strip fakes it by mixing in white,
 * which reads as washed-out pink. A rim color has no white to mix, so what the
 * strip shows matches what we picked. #8c261f (muddy dark red) -> #ff1000.
 */
function makeVisible(rgb: RGB): RGB {
  const { h } = rgbToHsv(rgb);
  return hsvToRgb({ h, s: 1, v: 1 });
}
