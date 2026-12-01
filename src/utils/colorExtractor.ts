import type { ColorPalette, RgbColor } from '../types/music';

export const PRESET_PALETTES: ColorPalette[] = [
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    primary: { r: 236, g: 72, b: 153 },
    secondary: { r: 56, g: 189, b: 248 },
    tertiary: { r: 168, g: 85, b: 247 },
    background: { r: 10, g: 7, b: 22 },
    highlight: { r: 253, g: 224, b: 255 },
  },
  {
    id: 'sunset-glow',
    name: 'Sunset Glow',
    primary: { r: 255, g: 94, b: 58 },
    secondary: { r: 255, g: 195, b: 49 },
    tertiary: { r: 192, g: 38, b: 211 },
    background: { r: 18, g: 7, b: 12 },
    highlight: { r: 255, g: 236, b: 209 },
  },
  {
    id: 'deep-aurora',
    name: 'Deep Aurora',
    primary: { r: 16, g: 185, b: 129 },
    secondary: { r: 59, g: 130, b: 246 },
    tertiary: { r: 139, g: 92, b: 246 },
    background: { r: 5, g: 13, b: 19 },
    highlight: { r: 204, g: 251, b: 241 },
  },
  {
    id: 'tokyo-rave',
    name: 'Tokyo Rave',
    primary: { r: 0, g: 245, b: 212 },
    secondary: { r: 255, g: 0, b: 110 },
    tertiary: { r: 131, g: 56, b: 236 },
    background: { r: 7, g: 6, b: 18 },
    highlight: { r: 235, g: 255, b: 252 },
  },
  {
    id: 'warm-vinyl',
    name: 'Warm Vinyl',
    primary: { r: 245, g: 158, b: 11 },
    secondary: { r: 239, g: 68, b: 68 },
    tertiary: { r: 251, g: 191, b: 36 },
    background: { r: 16, g: 10, b: 7 },
    highlight: { r: 254, g: 243, b: 199 },
  },
  {
    id: 'ocean-prism',
    name: 'Ocean Prism',
    primary: { r: 14, g: 165, b: 233 },
    secondary: { r: 99, g: 102, b: 241 },
    tertiary: { r: 45, g: 212, b: 191 },
    background: { r: 5, g: 10, b: 24 },
    highlight: { r: 224, g: 242, b: 254 },
  },
];

export function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function rgbToCss(color: RgbColor, alpha = 1): string {
  const r = clampChannel(color.r);
  const g = clampChannel(color.g);
  const b = clampChannel(color.b);
  if (alpha >= 0.999) {
    return `rgb(${r}, ${g}, ${b})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function rgbToHex(color: RgbColor): string {
  const toHex = (n: number) => clampChannel(n).toString(16).padStart(2, '0');
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
}

export function rgbToHsl(color: RgbColor): { h: number; s: number; l: number } {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
      break;
  }

  return { h: h / 6, s, l };
}

export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const normH = ((h % 1) + 1) % 1;
  const clampedS = Math.max(0, Math.min(1, s));
  const clampedL = Math.max(0, Math.min(1, l));

  if (clampedS === 0) {
    const val = Math.round(clampedL * 255);
    return { r: val, g: val, b: val };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = clampedL < 0.5 ? clampedL * (1 + clampedS) : clampedL + clampedS - clampedL * clampedS;
  const p = 2 * clampedL - q;

  return {
    r: clampChannel(hue2rgb(p, q, normH + 1 / 3) * 255),
    g: clampChannel(hue2rgb(p, q, normH) * 255),
    b: clampChannel(hue2rgb(p, q, normH - 1 / 3) * 255),
  };
}

export function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114);
}

export function lerpColor(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  };
}

export function lerpPalette(a: ColorPalette, b: ColorPalette, t: number): ColorPalette {
  return {
    id: t >= 0.5 ? b.id : a.id,
    name: t >= 0.5 ? b.name : a.name,
    primary: lerpColor(a.primary, b.primary, t),
    secondary: lerpColor(a.secondary, b.secondary, t),
    tertiary: lerpColor(a.tertiary, b.tertiary, t),
    background: lerpColor(a.background, b.background, t),
    highlight: lerpColor(a.highlight, b.highlight, t),
  };
}

function boostForLightShow(color: RgbColor): RgbColor {
  const { h, s, l } = rgbToHsl(color);
  // Keep authentic hue while ensuring lights glow vibrantly on a dark display.
  const boostedS = s < 0.14 ? s : Math.min(0.96, Math.max(s * 1.25, 0.58));
  const boostedL = Math.max(0.42, Math.min(0.68, l < 0.28 ? l + 0.24 : l));
  return hslToRgb(h, boostedS, boostedL);
}

function deriveComplementary(color: RgbColor, shift = 0.22): RgbColor {
  const { h, s, l } = rgbToHsl(color);
  return hslToRgb(h + shift, Math.max(0.65, s), Math.max(0.46, Math.min(0.65, l)));
}

export function buildPaletteFromColors(
  primaryRaw: RgbColor,
  secondaryRaw?: RgbColor,
  tertiaryRaw?: RgbColor,
  name = 'Extracted Palette',
  id = 'extracted',
): ColorPalette {
  const primary = boostForLightShow(primaryRaw);
  const secondary = secondaryRaw ? boostForLightShow(secondaryRaw) : deriveComplementary(primary, 0.18);
  const tertiary = tertiaryRaw ? boostForLightShow(tertiaryRaw) : deriveComplementary(primary, -0.22);

  const background = {
    r: clampChannel(primary.r * 0.08 + 5),
    g: clampChannel(primary.g * 0.08 + 5),
    b: clampChannel(primary.b * 0.08 + 11),
  };

  const highlight = lerpColor(lerpColor(primary, secondary, 0.35), { r: 255, g: 255, b: 255 }, 0.45);

  return {
    id,
    name,
    primary,
    secondary,
    tertiary,
    background,
    highlight,
  };
}

interface ColorBucket {
  rSum: number;
  gSum: number;
  bSum: number;
  count: number;
  score: number;
}

/**
 * Extracts a vibrant multi-color lighting palette from raw RGBA pixel data.
 * Quantizes colors into a 16x16x16 grid and ranks buckets by pixel count and saturation.
 */
export function extractPaletteFromPixels(
  pixels: Uint8ClampedArray | number[],
  name = 'Album Colors',
): ColorPalette {
  const buckets = new Map<number, ColorBucket>();
  const step = pixels.length > 64 * 64 * 4 ? 8 : 4;

  for (let i = 0; i + 3 < pixels.length; i += step) {
    const a = pixels[i + 3];
    if (a < 128) continue;

    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    const { s, l } = rgbToHsl({ r, g, b });
    // Filter out near-pure black and near-pure white when colorful pixels exist.
    if (l < 0.06 || l > 0.94) continue;

    const qr = r >> 4;
    const qg = g >> 4;
    const qb = b >> 4;
    const key = (qr << 8) | (qg << 4) | qb;

    const lightnessWeight = 1 - Math.abs(l - 0.52) * 1.3;
    const vibranceWeight = Math.pow(s + 0.15, 1.8) * Math.max(0.15, lightnessWeight);

    const existing = buckets.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count += 1;
      existing.score += vibranceWeight;
    } else {
      buckets.set(key, {
        rSum: r,
        gSum: g,
        bSum: b,
        count: 1,
        score: vibranceWeight,
      });
    }
  }

  if (buckets.size === 0) {
    return { ...PRESET_PALETTES[0], name };
  }

  const candidates = Array.from(buckets.values())
    .map((bucket) => ({
      color: {
        r: Math.round(bucket.rSum / bucket.count),
        g: Math.round(bucket.gSum / bucket.count),
        b: Math.round(bucket.bSum / bucket.count),
      },
      score: bucket.score,
    }))
    .sort((a, b) => b.score - a.score);

  const primary = candidates[0].color;
  const secondary = candidates.find((c) => colorDistance(primary, c.color) > 62)?.color;
  const tertiary = candidates.find(
    (c) =>
      colorDistance(primary, c.color) > 48 &&
      (!secondary || colorDistance(secondary, c.color) > 52),
  )?.color;

  return buildPaletteFromColors(primary, secondary, tertiary, name, `album-${Date.now()}`);
}

export function seedPaletteFromString(input: string): ColorPalette {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const baseHue = ((hash >>> 0) % 360) / 360;
  const secondHue = (baseHue + 0.19 + (((hash >>> 8) % 25) / 100)) % 1;
  const thirdHue = (baseHue + 0.62) % 1;

  return buildPaletteFromColors(
    hslToRgb(baseHue, 0.85, 0.56),
    hslToRgb(secondHue, 0.84, 0.58),
    hslToRgb(thirdHue, 0.8, 0.54),
    'Track Mood',
    `seed-${Math.abs(hash)}`,
  );
}

export async function extractPaletteFromImageUrl(
  imageUrl: string,
  trackLabel = 'Album Colors',
): Promise<ColorPalette> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      resolve(seedPaletteFromString(trackLabel || imageUrl));
    }, 5500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(seedPaletteFromString(trackLabel));
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const imageData = ctx.getImageData(0, 0, size, size);
        resolve(extractPaletteFromPixels(imageData.data, trackLabel));
      } catch {
        resolve(seedPaletteFromString(trackLabel || imageUrl));
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(seedPaletteFromString(trackLabel || imageUrl));
    };

    img.src = imageUrl;
  });
}
