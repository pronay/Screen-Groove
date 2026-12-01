import { describe, expect, it } from 'vitest';
import {
  extractPaletteFromPixels,
  lerpPalette,
  PRESET_PALETTES,
  rgbToCss,
  seedPaletteFromString,
} from './colorExtractor';

describe('colorExtractor', () => {
  it('extracts vibrant colors and ignores black/white background pixels', () => {
    const pixels = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i += 1) {
      const offset = i * 4;
      if (i < 50) {
        // Pure black background
        pixels[offset] = 4;
        pixels[offset + 1] = 4;
        pixels[offset + 2] = 4;
        pixels[offset + 3] = 255;
      } else if (i < 80) {
        // Vivid magenta
        pixels[offset] = 240;
        pixels[offset + 1] = 35;
        pixels[offset + 2] = 165;
        pixels[offset + 3] = 255;
      } else {
        // Vivid cyan
        pixels[offset] = 20;
        pixels[offset + 1] = 220;
        pixels[offset + 2] = 245;
        pixels[offset + 3] = 255;
      }
    }

    const palette = extractPaletteFromPixels(pixels, 'Test Cover');
    expect(palette.name).toBe('Test Cover');
    expect(palette.primary.r).toBeGreaterThan(150);
    expect(palette.primary.b).toBeGreaterThan(100);
    // Secondary should pick the contrasting cyan hue
    expect(palette.secondary.g).toBeGreaterThan(140);
    expect(palette.secondary.b).toBeGreaterThan(150);
  });

  it('interpolates cleanly between two palettes', () => {
    const a = PRESET_PALETTES[0];
    const b = PRESET_PALETTES[2];
    const mid = lerpPalette(a, b, 0.5);

    expect(mid.primary.r).toBeCloseTo((a.primary.r + b.primary.r) / 2, 1);
    expect(mid.primary.g).toBeCloseTo((a.primary.g + b.primary.g) / 2, 1);
    expect(rgbToCss(mid.primary, 0.5)).toContain('rgba(');
  });

  it('generates deterministic mood palettes from track labels', () => {
    const first = seedPaletteFromString('Daft Punk - Instant Crush');
    const second = seedPaletteFromString('Daft Punk - Instant Crush');
    expect(first).toEqual(second);
  });
});
