import { Disc3, Music2, Radio, Sparkles } from 'lucide-react';
import type { AudioMetrics, AudioSourceType, ColorPalette, TrackInfo } from '../types/music';
import { rgbToCss } from '../utils/colorExtractor';

interface NowPlayingCardProps {
  track: TrackInfo | null;
  palette: ColorPalette;
  audioSource: AudioSourceType;
  metrics: AudioMetrics;
  visible: boolean;
  onOpenConnect: () => void;
}

const SOURCE_LABELS: Record<TrackInfo['source'], string> = {
  manual: 'Preset Theme',
  lastfm: 'Spotify via Last.fm',
  'spotify-link': 'Spotify Share Link',
  'spotify-oauth': 'Spotify Live',
};

const AUDIO_LABELS: Record<AudioSourceType, string> = {
  none: 'Ambient Idle',
  mic: 'Live Mic Beat',
  tab: 'System / Tab Audio',
  demo: 'Demo Synth',
  file: 'Audio File',
};

export function NowPlayingCard({
  track,
  palette,
  audioSource,
  metrics,
  visible,
  onOpenConnect,
}: NowPlayingCardProps) {
  if (!visible) return null;

  const beatScale = 1 + metrics.beat * 0.06;
  const glowColor = rgbToCss(palette.primary, 0.5 + metrics.beat * 0.35);

  return (
    <div
      className="pointer-events-auto fixed left-1/2 top-5 z-20 w-[min(92vw,440px)] -translate-x-1/2 rounded-3xl border border-white/15 bg-black/45 p-4 backdrop-blur-2xl shadow-2xl transition-all duration-300 sm:top-7"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-4">
        {/* Album Artwork with beat-reactive aura */}
        <div
          className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-white/20 bg-white/5 transition-transform duration-75 sm:h-20 sm:w-20"
          style={{
            transform: `scale(${beatScale.toFixed(3)})`,
            boxShadow: `0 0 ${18 + metrics.beat * 26}px ${glowColor}`,
          }}
        >
          {track?.artworkUrl ? (
            <img
              src={track.artworkUrl}
              alt={`${track.title} album cover`}
              className="h-full w-full object-cover"
              crossOrigin="anonymous"
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center"
              style={{
                background: `linear-gradient(135deg, ${rgbToCss(palette.primary, 0.7)}, ${rgbToCss(palette.secondary, 0.7)})`,
              }}
            >
              <Disc3 className={`h-8 w-8 text-white/90 ${audioSource !== 'none' ? 'animate-slow-spin' : ''}`} />
            </div>
          )}
        </div>

        {/* Track info + badges */}
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium tracking-wide text-white/75">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5">
              {track?.source === 'lastfm' || track?.source === 'spotify-oauth' ? (
                <Radio className="h-3 w-3 text-emerald-400" />
              ) : (
                <Music2 className="h-3 w-3 text-sky-300" />
              )}
              {track ? SOURCE_LABELS[track.source] : 'Ready to Sync'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  audioSource === 'none'
                    ? 'bg-amber-300/70'
                    : audioSource === 'mic' && metrics.energy < 0.02 && metrics.beat < 0.02
                      ? 'bg-sky-300/75'
                      : 'bg-emerald-400 animate-pulse'
                }`}
              />
              {audioSource === 'mic' && metrics.energy < 0.02 && metrics.beat < 0.02
                ? 'Mic · Quiet'
                : AUDIO_LABELS[audioSource]}
            </span>
          </div>

          <h1 className="truncate text-base font-semibold text-white sm:text-lg">
            {track ? track.title : 'Tap Mic or Connect Spotify'}
          </h1>
          <p className="truncate text-xs text-white/70 sm:text-sm">
            {track ? track.artist : 'Sync album colors & dance lights to your room'}
          </p>

          {/* Mini Frequency & Palette Footer */}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            {/* Color Swatches */}
            <div className="flex items-center gap-1.5" title={`Palette: ${palette.name}`}>
              {[palette.primary, palette.secondary, palette.tertiary, palette.highlight].map(
                (col, i) => (
                  <span
                    key={i}
                    className="h-3.5 w-3.5 rounded-full border border-white/25 shadow-sm"
                    style={{ backgroundColor: rgbToCss(col) }}
                  />
                ),
              )}
            </div>

            {/* Live Bass/Mid/High Bars + BPM */}
            <div className="flex items-center gap-2">
              <div className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
                {[metrics.subBass, metrics.bass, metrics.mid, metrics.high].map((level, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-white/85 transition-all duration-75"
                    style={{
                      height: `${Math.max(20, Math.round(level * 100))}%`,
                      backgroundColor:
                        idx < 2 ? rgbToCss(palette.primary) : rgbToCss(palette.secondary),
                    }}
                  />
                ))}
              </div>
              {metrics.bpm > 0 && (
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white/90">
                  {metrics.bpm} BPM
                </span>
              )}
              <button
                type="button"
                onClick={onOpenConnect}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-white/25 transition"
              >
                <Sparkles className="h-3 w-3" />
                Setup
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
