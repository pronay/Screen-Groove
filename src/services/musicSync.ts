import type { TrackInfo } from '../types/music';

const LASTFM_PLACEHOLDER_HASH = '2a96cbd8b46e442fc41c2b86b821562f';
const SPOTIFY_AUTH_STORAGE_KEY = 'luminasync_spotify_auth';
const SPOTIFY_PKCE_STORAGE_KEY = 'luminasync_spotify_pkce';

export interface SpotifyTokenBundle {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  clientId: string;
}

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
    // Strip locale prefix such as /intl-en/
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

function generateRandomString(length: number): string {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const randomValues = new Uint8Array(length);
  window.crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (v) => charset[v % charset.length]).join('');
}

async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getSpotifyRedirectUri(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export function loadStoredSpotifyTokens(): SpotifyTokenBundle | null {
  try {
    const raw = localStorage.getItem(SPOTIFY_AUTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SpotifyTokenBundle;
  } catch {
    return null;
  }
}

export function clearStoredSpotifyTokens(): void {
  localStorage.removeItem(SPOTIFY_AUTH_STORAGE_KEY);
  localStorage.removeItem(SPOTIFY_PKCE_STORAGE_KEY);
}

export async function startSpotifyPkceLogin(clientId: string): Promise<void> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error('Enter a Spotify Client ID first.');
  }

  const verifier = generateRandomString(64);
  const challenge = await sha256Base64Url(verifier);
  const state = generateRandomString(16);

  localStorage.setItem(
    SPOTIFY_PKCE_STORAGE_KEY,
    JSON.stringify({ verifier, state, clientId: cleanClientId }),
  );

  const params = new URLSearchParams({
    client_id: cleanClientId,
    response_type: 'code',
    redirect_uri: getSpotifyRedirectUri(),
    state,
    scope: 'user-read-currently-playing user-read-playback-state',
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });

  window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
}

export async function handleSpotifyOAuthCallback(): Promise<SpotifyTokenBundle | null> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const error = params.get('error');

  if (error) {
    window.history.replaceState({}, document.title, getSpotifyRedirectUri());
    throw new Error(`Spotify authorization canceled or denied: ${error}`);
  }

  if (!code || !state) return null;

  const rawPkce = localStorage.getItem(SPOTIFY_PKCE_STORAGE_KEY);
  if (!rawPkce) return null;

  const pkce = JSON.parse(rawPkce) as { verifier: string; state: string; clientId: string };
  if (pkce.state !== state) {
    throw new Error('Spotify OAuth state mismatch.');
  }

  const body = new URLSearchParams({
    client_id: pkce.clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: pkce.verifier,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  window.history.replaceState({}, document.title, getSpotifyRedirectUri());
  localStorage.removeItem(SPOTIFY_PKCE_STORAGE_KEY);

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Spotify token exchange failed (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  const bundle: SpotifyTokenBundle = {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresAt: Date.now() + tokenData.expires_in * 1000 - 30_000,
    clientId: pkce.clientId,
  };

  localStorage.setItem(SPOTIFY_AUTH_STORAGE_KEY, JSON.stringify(bundle));
  return bundle;
}

async function refreshSpotifyToken(bundle: SpotifyTokenBundle): Promise<SpotifyTokenBundle> {
  if (!bundle.refreshToken) {
    throw new Error('Spotify session expired. Please reconnect.');
  }

  const body = new URLSearchParams({
    client_id: bundle.clientId,
    grant_type: 'refresh_token',
    refresh_token: bundle.refreshToken,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    clearStoredSpotifyTokens();
    throw new Error('Spotify token refresh failed. Please reconnect.');
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  const updated: SpotifyTokenBundle = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? bundle.refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000 - 30_000,
    clientId: bundle.clientId,
  };

  localStorage.setItem(SPOTIFY_AUTH_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export async function fetchSpotifyCurrentlyPlaying(
  bundle: SpotifyTokenBundle,
): Promise<{ track: TrackInfo | null; bundle: SpotifyTokenBundle }> {
  let activeBundle = bundle;
  if (Date.now() >= activeBundle.expiresAt) {
    activeBundle = await refreshSpotifyToken(activeBundle);
  }

  const res = await fetch('https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode', {
    headers: {
      Authorization: `Bearer ${activeBundle.accessToken}`,
    },
  });

  if (res.status === 204) {
    return { track: null, bundle: activeBundle };
  }

  if (res.status === 401) {
    activeBundle = await refreshSpotifyToken(activeBundle);
    return fetchSpotifyCurrentlyPlaying(activeBundle);
  }

  if (res.status === 403) {
    throw new Error(
      'Spotify returned 403 Forbidden. Spotify Developer Mode apps require Premium on the app owner account and your email allowlisted.',
    );
  }

  if (!res.ok) {
    throw new Error(`Spotify playback check failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    is_playing?: boolean;
    currently_playing_type?: string;
    item?: {
      name?: string;
      artists?: Array<{ name?: string }>;
      show?: { name?: string };
      album?: {
        name?: string;
        images?: Array<{ url?: string }>;
      };
      images?: Array<{ url?: string }>;
      external_urls?: { spotify?: string };
    };
  };

  if (!data.item?.name) {
    return { track: null, bundle: activeBundle };
  }

  const artist =
    data.item.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
    data.item.show?.name ||
    'Spotify';

  const artworkUrl = data.item.album?.images?.[0]?.url || data.item.images?.[0]?.url;

  return {
    bundle: activeBundle,
    track: {
      title: data.item.name,
      artist,
      album: data.item.album?.name,
      artworkUrl,
      sourceUrl: data.item.external_urls?.spotify,
      source: 'spotify-oauth',
      isPlaying: Boolean(data.is_playing),
      updatedAt: Date.now(),
    },
  };
}
