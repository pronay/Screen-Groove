import { useEffect, useRef, useState } from 'react';
import type {
  AudioMetrics,
  ColorPalette,
  StageTextConfig,
  StageTextPlacement,
} from '../types/music';
import { rgbToCss } from '../utils/colorExtractor';

interface StageTypographyOverlayProps {
  config: StageTextConfig;
  metrics: AudioMetrics;
  palette: ColorPalette;
  gentleMode: boolean;
  hudVisible: boolean;
}

const ROTATION_PLACEMENTS: Array<Exclude<StageTextPlacement, 'auto'>> = [
  'center',
  'bottom',
  'top',
];

export function StageTypographyOverlay({
  config,
  metrics,
  palette,
  gentleMode,
  hudVisible,
}: StageTypographyOverlayProps) {
  const [intervalVisible, setIntervalVisible] = useState(true);
  const [autoIndex, setAutoIndex] = useState(0);
  const hideTimerRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<number>(0);

  const hasContent =
    config.enabled &&
    Boolean(config.primaryName.trim() || config.secondaryTag.trim() || config.message.trim());

  const triggerReveal = () => {
    setIntervalVisible(true);
    setAutoIndex((i) => (i + 1) % ROTATION_PLACEMENTS.length);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setIntervalVisible(false);
    }, 4500);
  };

  useEffect(() => {
    if (!hasContent) return;

    if (config.behavior !== 'interval') {
      setIntervalVisible(true);
      return;
    }

    // Reveal immediately when switching to interval mode, then repeat periodically.
    triggerReveal();
    const intervalMs = Math.max(6, config.intervalSeconds) * 1000;
    const id = window.setInterval(() => {
      lastTriggerRef.current = Date.now();
      triggerReveal();
    }, intervalMs);

    return () => {
      window.clearInterval(id);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [hasContent, config.behavior, config.intervalSeconds]);

  // Also trigger dramatic interval entrance on musical Drops!
  useEffect(() => {
    if (!hasContent || config.behavior !== 'interval') return;
    if (metrics.isDropFrame && Date.now() - lastTriggerRef.current > 3500) {
      lastTriggerRef.current = Date.now();
      triggerReveal();
    }
  }, [hasContent, config.behavior, metrics.isDropFrame]);

  if (!hasContent) return null;

  const isVisible = config.behavior !== 'interval' || intervalVisible;
  const activePlacement: Exclude<StageTextPlacement, 'auto'> =
    config.placement === 'auto' ? ROTATION_PLACEMENTS[autoIndex] : config.placement;

  const beatScale =
    config.behavior === 'pulse' || config.behavior === 'interval'
      ? 1 +
        (gentleMode ? metrics.beat * 0.04 : metrics.beat * 0.085) +
        (gentleMode ? metrics.drop * 0.05 : metrics.drop * 0.14)
      : 1;

  const rgbOffset =
    !gentleMode && (config.behavior === 'pulse' || metrics.drop > 0.1)
      ? Math.round(metrics.beat * 3 + metrics.drop * 8)
      : 0;

  const positionClass =
    activePlacement === 'center'
      ? 'inset-x-4 top-1/2 -translate-y-1/2 text-center'
      : activePlacement === 'top'
        ? `${hudVisible ? 'top-36 sm:top-40' : 'top-8'} inset-x-4 text-center`
        : `${hudVisible ? 'bottom-36 sm:bottom-36' : 'bottom-10'} inset-x-4 text-center`;

  const glowPrimary = rgbToCss(palette.primary, 0.85);
  const glowSecondary = rgbToCss(palette.secondary, 0.8);
  const glowHighlight = rgbToCss(palette.highlight, 0.9);

  const isCenter = activePlacement === 'center';

  const primarySizeClass = isCenter
    ? 'text-4xl sm:text-6xl md:text-7xl'
    : 'text-2xl sm:text-4xl';

  const textShadow =
    config.style === 'neon'
      ? `0 0 14px ${glowPrimary}, 0 0 36px ${glowSecondary}${
          rgbOffset > 0
            ? `, ${rgbOffset}px 0 0 ${glowPrimary}, -${rgbOffset}px 0 0 ${glowSecondary}`
            : ''
        }`
      : rgbOffset > 0
        ? `${rgbOffset}px 0 0 ${glowPrimary}, -${rgbOffset}px 0 0 ${glowSecondary}, 0 10px 30px rgba(0,0,0,0.65)`
        : '0 10px 32px rgba(0,0,0,0.65)';

  return (
    <div
      className={`pointer-events-none fixed z-10 flex flex-col items-center justify-center transition-all duration-500 ${positionClass} ${
        isVisible ? 'opacity-100 blur-0' : 'opacity-0 scale-95 blur-sm'
      }`}
      aria-live="polite"
    >
      <div
        className={`max-w-[92vw] transition-transform duration-75 ${
          config.style === 'glass'
            ? 'rounded-3xl border border-white/20 bg-black/45 px-6 py-4 backdrop-blur-xl shadow-2xl'
            : 'px-3 py-1'
        }`}
        style={{
          transform: `scale(${beatScale.toFixed(3)})`,
          borderColor: config.style === 'glass' ? rgbToCss(palette.primary, 0.45) : undefined,
        }}
      >
        {config.secondaryTag.trim() && (
          <div
            className={`mb-1.5 font-semibold tracking-[0.28em] uppercase ${
              isCenter ? 'text-xs sm:text-sm' : 'text-[10px] sm:text-xs'
            }`}
            style={{
              color: rgbToCss(palette.highlight, 0.9),
              textShadow: `0 0 16px ${glowPrimary}`,
            }}
          >
            {config.secondaryTag}
          </div>
        )}

        {config.primaryName.trim() && (
          <div
            className={`leading-none ${primarySizeClass} ${
              config.style === 'brutalist'
                ? 'font-black uppercase tracking-[0.12em] text-white'
                : config.style === 'neon'
                  ? 'font-extrabold uppercase tracking-[0.1em] text-transparent bg-clip-text'
                  : 'font-bold tracking-tight text-white'
            }`}
            style={{
              backgroundImage:
                config.style === 'neon'
                  ? `linear-gradient(120deg, ${glowHighlight}, ${glowPrimary}, ${glowSecondary})`
                  : undefined,
              WebkitTextStroke:
                config.style === 'neon' ? `1.5px ${rgbToCss(palette.highlight, 0.7)}` : undefined,
              textShadow,
            }}
          >
            {config.primaryName}
          </div>
        )}

        {config.message.trim() && (
          <div
            className={`mt-2 font-medium tracking-[0.18em] uppercase text-white/90 ${
              isCenter ? 'text-sm sm:text-xl' : 'text-xs sm:text-sm'
            }`}
            style={{
              textShadow: `0 0 20px ${glowSecondary}, 0 4px 16px rgba(0,0,0,0.7)`,
            }}
          >
            {config.message}
          </div>
        )}
      </div>
    </div>
  );
}
