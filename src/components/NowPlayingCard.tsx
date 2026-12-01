import { Disc3, Music2, Radio, Sparkles } from 'lucide-react';
import type { AudioMetrics, AudioSourceType, ColorPalette, TrackInfo } from '../types/music';
import type { PartyStatusSnapshot } from '../services/partySync';
import { rgbToCss } from '../utils/colorExtractor';

interface NowPlayingCardProps {
  track: TrackInfo | null;
  palette: ColorPalette;
  audioSource: AudioSourceType;
  partyStatus: PartyStatusSnapshot;
  metrics: AudioMetrics;
  visible: boolean;
}

const SOURCE_LABELS: Record<TrackInfo['source'], string> = {
  lastfm: 'Spotify via Last.fm',
  'spotify-link': 'Spotify Share Link',
};

export function NowPlayingCard({
  track,
  palette,
  audioSource,
  partyStatus,
  metrics,
  visible,
}: NowPlayingCardProps) {
  if (!visible) return null;

  const beatScale = 1 + metrics.beat * 0.06;
  const glowColor = rgbToCss(palette.primary, 0.5 + metrics.beat * 0.35);
  const isGuest = partyStatus.connectionMode === 'guest';
  const isQuietMic =
    !isGuest && audioSource === 'mic' && metrics.energy < 0.02 && metrics.beat < 0.02;

  const audioBadgeLabel = isGuest
    ? `Party · ${partyStatus.roomCode}`
    : audioSource === 'none'
      ? 'Mic Off'
      : isQuietMic
        ? 'Mic · Quiet'
        : 'Mic Live';

  const audioDotClass = isGuest
    ? 'bg-fuchsia-400 animate-pulse'
    : audioSource === 'none'
      ? 'bg-white/40'
      : isQuietMic
        ? 'bg-sky-300/80'
        : 'bg-emerald-400 animate-pulse';

  const energyStateLabel =
    metrics.drop > 0.35 ? 'DROP' : metrics.buildup > 0.35 ? 'BUILDUP' : null;

  return (
    <div
      className="pointer-events-auto fixed left-1/2 top-5 z-20 w-[min(92vw,440px)] -translate-x-1/2 rounded-3xl border border-white/15 bg-black/50 p-4 backdrop-blur-2xl shadow-2xl transition-all duration-300 sm:top-7"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-4">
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
              <Disc3
                className={`h-8 w-8 text-white/90 ${
                  (audioSource === 'mic' && !isQuietMic) || (isGuest && metrics.energy > 0.04)
                    ? 'animate-slow-spin'
                    : ''
                }`}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium tracking-wide text-white/75">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5">
              {track?.source === 'lastfm' ? (
                <Radio className="h-3 w-3 text-emerald-400" />
              ) : (
                <Music2 className="h-3 w-3 text-sky-300" />
              )}
              {track ? SOURCE_LABELS[track.source] : 'Screen Groove'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5">
              <span className={`h-1.5 w-1.5 rounded-full ${audioDotClass}`} />
              {audioBadgeLabel}
            </span>
            {energyStateLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/30 px-2 py-0.5 text-[10px] font-bold tracking-wider text-fuchsia-200">
                <Sparkles className="h-2.5 w-2.5" />
                {energyStateLabel}
              </span>
            )}
          </div>

          <h1 className="truncate text-base font-semibold text-white sm:text-lg">
            {track ? track.title : isGuest ? 'Synced to Host Stage' : 'Ready to Sync'}
          </h1>
          <p className="truncate text-xs text-white/70 sm:text-sm">
            {track
              ? track.artist
              : isGuest
                ? 'Receiving live lighting & beats'
                : 'Start Mic or open Stage & Sync below'}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-3">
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

            <div className="flex items-center gap-2">
              <div className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
                {[metrics.subBass, metrics.bass, metrics.mid, metrics.high].map((level, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-white/85 transition-all duration-75"
                    style={{
                      height: `${Math.max(15, Math.round(level * 100))}%`,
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
