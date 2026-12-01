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

export type LightMode =
  | 'lasers'
  | 'matrix'
  | 'arena'
  | 'strobe'
  | 'monolith'
  | 'spectrum'
  | 'radial'
  | 'wave'
  | 'grid'
  | 'tunnel'
  | 'kaleido'
  | 'prism'
  | 'warp'
  | 'aurora';

export type AutoCycleSetting = 'off' | 'drops' | '30s';

export type VibeProfile = 'home' | 'party' | 'club';

export type PartyRole = 'sync' | 'left' | 'right' | 'chase';

export type StageTextPlacement = 'center' | 'top' | 'bottom' | 'auto';

export type StageTextBehavior = 'steady' | 'pulse' | 'interval';

export type StageTextStyle = 'brutalist' | 'neon' | 'glass';

export interface StageTextConfig {
  enabled: boolean;
  primaryName: string;
  secondaryTag: string;
  message: string;
  placement: StageTextPlacement;
  behavior: StageTextBehavior;
  intervalSeconds: number;
  style: StageTextStyle;
}

export type AudioSourceType = 'none' | 'mic';

export type SyncSourceType = 'lastfm' | 'spotify-link';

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
  snare: number;
  buildup: number;
  drop: number;
  isBeatFrame: boolean;
  isSnareFrame: boolean;
  isDropFrame: boolean;
  bpm: number;
  spectrum: Float32Array;
  peakLevel: number;
}

export interface LightConfig {
  profile: VibeProfile;
  mode: LightMode;
  autoCycle: AutoCycleSetting;
  sharpness: number;
  sensitivity: number;
  noiseGate: number;
  intensity: number;
  autoGain: boolean;
  gentleMode: boolean;
  paletteLocked: boolean;
  showArtworkCard: boolean;
  stageText: StageTextConfig;
}

export interface LastFmCredentials {
  username: string;
  apiKey: string;
  pollIntervalMs: number;
}
