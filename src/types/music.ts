export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ColorPalette {
  id: string;
  name: string;
  primary: RgbColor;
  secondary: RgbColor;
  tertiary: RgbColor;
  background: RgbColor;
  highlight: RgbColor;
}

export type LightMode = 'aurora' | 'zones' | 'halo' | 'pulse' | 'lava';

export type AudioSourceType = 'none' | 'mic' | 'tab' | 'demo' | 'file';

export type SyncSourceType = 'manual' | 'lastfm' | 'spotify-link' | 'spotify-oauth';

export interface TrackInfo {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  sourceUrl?: string;
  source: SyncSourceType;
  isPlaying: boolean;
  updatedAt: number;
}

export interface AudioMetrics {
  subBass: number;
  bass: number;
  mid: number;
  high: number;
  energy: number;
  beat: number;
  isBeatFrame: boolean;
  bpm: number;
  spectrum: Float32Array;
  peakLevel: number;
}

export interface LightConfig {
  mode: LightMode;
  sensitivity: number;
  noiseGate: number;
  intensity: number;
  autoGain: boolean;
  gentleMode: boolean;
  paletteLocked: boolean;
  showArtworkCard: boolean;
  autoHideHud: boolean;
}

export interface LastFmCredentials {
  username: string;
  apiKey: string;
  pollIntervalMs: number;
}

export interface SpotifyOAuthConfig {
  clientId: string;
}
