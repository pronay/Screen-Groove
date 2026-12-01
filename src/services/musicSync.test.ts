import { describe, expect, it } from 'vitest';
import { isValidLastFmImage, normalizeSpotifyUrl } from './musicSync';

describe('musicSync helpers', () => {
  it('normalizes Spotify share URLs and Spotify URIs', () => {
    expect(normalizeSpotifyUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc')).toBe(
      'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
    );
    expect(
      normalizeSpotifyUrl('https://open.spotify.com/intl-en/album/1ATL5GLyefJaxhQzSPVrLX'),
    ).toBe('https://open.spotify.com/album/1ATL5GLyefJaxhQzSPVrLX');
    expect(normalizeSpotifyUrl('spotify:track:4cOdK2wGLETKBW3PvgPWqT')).toBe(
      'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
    );
  });

  it('rejects non-Spotify URLs', () => {
    expect(normalizeSpotifyUrl('https://example.com/track/123')).toBeNull();
    expect(normalizeSpotifyUrl('not a url')).toBeNull();
  });

  it('filters out Last.fm placeholder star images', () => {
    expect(
      isValidLastFmImage('https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png'),
    ).toBe(false);
    expect(
      isValidLastFmImage('https://lastfm.freetls.fastly.net/i/u/300x300/realcover123.jpg'),
    ).toBe(true);
    expect(isValidLastFmImage(undefined)).toBe(false);
  });
});
