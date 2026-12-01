import type { LightConfig, LightMode, VibeProfile } from '../types/music';

export interface VibePresetMeta {
  id: VibeProfile;
  label: string;
  subtitle: string;
  patch: Partial<LightConfig>;
}

export interface EffectMetadata {
  id: LightMode;
  label: string;
  category: 'club' | 'vector' | '3d';
  description: string;
}

export const EFFECT_CATEGORIES: Array<{ id: EffectMetadata['category']; label: string }> = [
  { id: 'club', label: 'Club & Festival Rigs' },
  { id: 'vector', label: 'Razor Vector & Spectrum' },
  { id: '3d', label: '3D Geometry & Kaleidoscope' },
];

export const EFFECTS_LIBRARY: EffectMetadata[] = [
  {
    id: 'lasers',
    label: 'Laser Cage',
    category: 'club',
    description: 'Razor-sharp overhead laser fans and horizontal truss sweeps',
  },
  {
    id: 'matrix',
    label: 'LED Matrix',
    category: 'club',
    description: 'Crisp 16x10 pixel-mapped LED diode wall and snare strobe chases',
  },
  {
    id: 'arena',
    label: 'Spot Arena',
    category: 'club',
    description: 'Sweeping moving-head stage cones and blinder lamps',
  },
  {
    id: 'strobe',
    label: 'Strobe Bars',
    category: 'club',
    description: 'Industrial horizontal and vertical truss strobe bar chases',
  },
  {
    id: 'monolith',
    label: 'Monolith',
    category: 'club',
    description: 'Minimalist towering vertical stage pillars and drop floods',
  },
  {
    id: 'spectrum',
    label: 'Razor EQ',
    category: 'vector',
    description: 'Crisp mirrored 64-band equalizer bars with glowing peak lines',
  },
  {
    id: 'radial',
    label: 'Cyber Ring',
    category: 'vector',
    description: 'Circular vector spectrum halo, polygons, and shockwave rings',
  },
  {
    id: 'wave',
    label: 'Oscilloscope',
    category: 'vector',
    description: 'Multi-harmonic razor vector waveforms and intersecting synth waves',
  },
  {
    id: 'grid',
    label: 'Cyber Grid',
    category: 'vector',
    description: 'Outrun perspective wireframe grid, synth sun, and speed lines',
  },
  {
    id: 'tunnel',
    label: 'Hyper Tunnel',
    category: '3d',
    description: 'Crisp wireframe 3D hexagonal corridor with chromatic drop warp',
  },
  {
    id: 'kaleido',
    label: 'Kaleidoscope',
    category: '3d',
    description: '10-fold rotating sacred geometry mandala fracturing on beats',
  },
  {
    id: 'prism',
    label: 'Crystal Prism',
    category: '3d',
    description: 'Faceted geometric crystal shards splitting RGB light rays',
  },
  {
    id: 'warp',
    label: 'Warp Field',
    category: '3d',
    description: 'Sharp vector hyperspace star streaks accelerating on buildups',
  },
  {
    id: 'aurora',
    label: 'Aurora Lounge',
    category: '3d',
    description: 'Fluid organic plasma waves for ambient home listening',
  },
];

export const VIBE_PROFILES: VibePresetMeta[] = [
  {
    id: 'home',
    label: 'Home Lounge',
    subtitle: 'Ambient aurora or crisp wave, Gentle Mode on, cozy brightness',
    patch: {
      profile: 'home',
      mode: 'aurora',
      sharpness: 0.78,
      intensity: 0.8,
      sensitivity: 1.05,
      gentleMode: true,
      showArtworkCard: true,
      autoCycle: 'off',
    },
  },
  {
    id: 'party',
    label: 'House Party',
    subtitle: 'Crisp LED & vector visuals, auto-cycles on drops, high punch',
    patch: {
      profile: 'party',
      mode: 'radial',
      sharpness: 0.92,
      intensity: 0.95,
      sensitivity: 1.2,
      gentleMode: false,
      showArtworkCard: true,
      autoCycle: 'drops',
    },
  },
  {
    id: 'club',
    label: 'Club / DJ',
    subtitle: 'Maximum vector sharpness, laser rigs & pure LED wall backdrop',
    patch: {
      profile: 'club',
      mode: 'lasers',
      sharpness: 1.0,
      intensity: 1.0,
      sensitivity: 1.3,
      gentleMode: false,
      showArtworkCard: false,
      autoCycle: 'drops',
    },
  },
];
