import type { LightConfig, VibeProfile } from '../types/music';

export interface VibePresetMeta {
  id: VibeProfile;
  label: string;
  subtitle: string;
  patch: Partial<LightConfig>;
}

export const VIBE_PROFILES: VibePresetMeta[] = [
  {
    id: 'home',
    label: 'Home Lounge',
    subtitle: 'Smooth ambient wash, Gentle Mode on, comfortable brightness',
    patch: {
      profile: 'home',
      mode: 'aurora',
      intensity: 0.78,
      sensitivity: 1.05,
      gentleMode: true,
      showArtworkCard: true,
    },
  },
  {
    id: 'party',
    label: 'House Party',
    subtitle: 'High-energy LED wall, full color punch & drop flashes',
    patch: {
      profile: 'party',
      mode: 'matrix',
      intensity: 0.95,
      sensitivity: 1.2,
      gentleMode: false,
      showArtworkCard: true,
    },
  },
  {
    id: 'club',
    label: 'Club / DJ',
    subtitle: 'Laser rig backdrop, pure stage wall, maximum drop impact',
    patch: {
      profile: 'club',
      mode: 'lasers',
      intensity: 1.0,
      sensitivity: 1.3,
      gentleMode: false,
      showArtworkCard: false,
    },
  },
];
