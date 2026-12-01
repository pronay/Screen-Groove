import type { TrackInfo } from '../types/music';

const LASTFM_PLACEHOLDER_HASH = '2a96cbd8b46e442fc41c2b86b821562f';

export interface SearchTrackResult {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  sourceUrl?: string;
}

export function normalizeSpotifyUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Handle spotify:track:ID or spotify:album:ID or spotify:playlist:ID
  const uriMatch = /^spotify:(track|album|playlist|episode|artist):([a-zA-Z0-9]+)$/.exec(trimmed);
  if (uriMatch) {
    return `https://open.spotify.com/${uriMatch[1]}/${uriMatch[2]}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.endsWith('spotify.com')) {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/^\/intl-[a-z-]+/i, '');
    return `https://open.spotify.com${cleanPath}`;
  } catch {
    return null;
  }
}

export function isValidLastFmImage(url: string | undefined): boolean {
  if (!url) return false;
  return !url.includes(LASTFM_PLACEHOLDER_HASH);
}

export async function searchTracksItunes(query: string, limit = 6): Promise<SearchTrackResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&entity=song&limit=${limit}`;
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`Track search failed (${response.status})`);
  }
  const data = (await response.json()) as {
    results?: Array<{
      trackName?: string;
      artistName?: string;
      collectionName?: string;
      artworkUrl100?: string;
      trackViewUrl?: string;
    }>;
  };

  return (data.results ?? [])
    .filter((item) => item.trackName && item.artistName)
    .map((item) => ({
      title: item.trackName!,
      artist: item.artistName!,
      album: item.collectionName ?? '',
      artworkUrl: (item.artworkUrl100 ?? '').replace('100x100bb', '600x600bb'),
      sourceUrl: item.trackViewUrl,
    }));
}

export async function fetchLastFmNowPlaying(
  username: string,
  apiKey: string,
): Promise<TrackInfo | null> {
  const cleanUser = username.trim();
  const cleanKey = apiKey.trim();
  if (!cleanUser || !cleanKey) {
    throw new Error('Enter both your Last.fm username and API key.');
  }

  const url =
    `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks` +
    `&user=${encodeURIComponent(cleanUser)}` +
    `&api_key=${encodeURIComponent(cleanKey)}` +
    `&format=json&limit=2`;

  const res = await fetch(url);
  const payload = (await res.json()) as {
    error?: number;
    message?: string;
    recenttracks?: {
      track?:
        | Array<{
            name?: string;
            url?: string;
            artist?: { '#text'?: string };
            album?: { '#text'?: string };
            image?: Array<{ '#text'?: string; size?: string }>;
            '@attr'?: { nowplaying?: string };
          }>
        | {
            name?: string;
            url?: string;
            artist?: { '#text'?: string };
            album?: { '#text'?: string };
            image?: Array<{ '#text'?: string; size?: string }>;
            '@attr'?: { nowplaying?: string };
          };
    };
  };

  if (!res.ok || payload.error) {
    throw new Error(payload.message || `Last.fm API error (${res.status})`);
  }

  const rawTracks = payload.recenttracks?.track;
  const list = Array.isArray(rawTracks) ? rawTracks : rawTracks ? [rawTracks] : [];
  if (list.length === 0) return null;

  const first = list[0];
  const title = first.name?.trim();
  const artist = first.artist?.['#text']?.trim();
  if (!title || !artist) return null;

  const isPlaying = first['@attr']?.nowplaying === 'true';
  const images = first.image ?? [];
  const preferredImage =
    images.find((img) => img.size === 'extralarge')?.['#text'] ||
    images.find((img) => img.size === 'large')?.['#text'] ||
    images[images.length - 1]?.['#text'];

  let artworkUrl = isValidLastFmImage(preferredImage) ? preferredImage : undefined;

  if (!artworkUrl) {
    try {
      const itunesHits = await searchTracksItunes(`${artist} ${title}`, 1);
      if (itunesHits[0]?.artworkUrl) {
        artworkUrl = itunesHits[0].artworkUrl;
      }
    } catch {
      // Fall back gracefully without artwork
    }
  }

  return {
    title,
    artist,
    album: first.album?.['#text']?.trim() || undefined,
    artworkUrl,
    sourceUrl: first.url,
    source: 'lastfm',
    isPlaying,
    updatedAt: Date.now(),
  };
}

export async function fetchSpotifyLinkInfo(rawUrl: string): Promise<TrackInfo> {
  const normalized = normalizeSpotifyUrl(rawUrl);
  if (!normalized) {
    throw new Error('Paste a valid Spotify track, album, or playlist link (open.spotify.com/...).');
  }

  const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(normalized)}`;
  const res = await fetch(oembedUrl);
  if (!res.ok) {
    throw new Error(`Could not load Spotify link (${res.status}). Check that the link is public.`);
  }

  const data = (await res.json()) as {
    title?: string;
    thumbnail_url?: string;
  };

  const title = data.title?.trim() || 'Spotify Selection';

  return {
    title,
    artist: 'Spotify Share Link',
    artworkUrl: data.thumbnail_url,
    sourceUrl: normalized,
    source: 'spotify-link',
    isPlaying: true,
    updatedAt: Date.now(),
  };
}
