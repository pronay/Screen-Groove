import {
  EyeOff,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  SlidersHorizontal,
  Square,
  Sun,
  Zap,
} from 'lucide-react';
import type { AudioSourceType, LightConfig, LightMode } from '../types/music';

interface ControlDockProps {
  visible: boolean;
  audioSource: AudioSourceType;
  config: LightConfig;
  isFullscreen: boolean;
  wakeLockActive: boolean;
  onToggleMic: () => void;
  onToggleDemo: () => void;
  onModeChange: (mode: LightMode) => void;
  onIntensityChange: (intensity: number) => void;
  onTapTempo: () => void;
  onToggleWakeLock: () => void;
  onToggleFullscreen: () => void;
  onHideHud: () => void;
  onOpenModal: () => void;
}

const MODES: Array<{ id: LightMode; label: string }> = [
  { id: 'aurora', label: 'Aurora' },
  { id: 'zones', label: 'Zones' },
  { id: 'halo', label: 'Halo' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'lava', label: 'Lava' },
];

export function ControlDock({
  visible,
  audioSource,
  config,
  isFullscreen,
  wakeLockActive,
  onToggleMic,
  onToggleDemo,
  onModeChange,
  onIntensityChange,
  onTapTempo,
  onToggleWakeLock,
  onToggleFullscreen,
  onHideHud,
  onOpenModal,
}: ControlDockProps) {
  if (!visible) {
    return (
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
        <span className="rounded-full bg-black/35 px-3 py-1 text-[11px] text-white/55 backdrop-blur-md">
          Tap anywhere to show controls
        </span>
      </div>
    );
  }

  const isMicActive = audioSource === 'mic';
  const isDemoActive = audioSource === 'demo';

  return (
    <div
      className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex w-[min(95vw,660px)] -translate-x-1/2 flex-col gap-2.5 rounded-3xl border border-white/15 bg-black/50 p-3 backdrop-blur-2xl shadow-2xl sm:bottom-6 sm:p-3.5"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Row: Light Modes */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
        <div className="flex items-center gap-1.5">
          {MODES.map((m) => {
            const active = config.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onModeChange(m.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-white text-black shadow-md'
                    : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Brightness Quick Slider (desktop inline) */}
        <div className="hidden items-center gap-2 pl-2 sm:flex">
          <Sun className="h-3.5 w-3.5 text-white/70" />
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={config.intensity}
            onChange={(e) => onIntensityChange(parseFloat(e.target.value))}
            className="lumina-range w-24"
            aria-label="Light brightness"
          />
        </div>
      </div>

      {/* Bottom Row: Audio + Utility Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              isMicActive
                ? 'bg-emerald-400 text-black shadow-[0_0_20px_rgba(52,211,153,0.45)]'
                : 'bg-white text-black hover:bg-white/90'
            }`}
          >
            {isMicActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            {isMicActive ? 'Mic Live' : 'Start Mic'}
          </button>

          <button
            type="button"
            onClick={onToggleDemo}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition ${
              isDemoActive
                ? 'bg-fuchsia-500 text-white shadow-[0_0_18px_rgba(217,70,239,0.5)]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
            title="Test light show with built-in beat synthesizer"
          >
            {isDemoActive ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {isDemoActive ? 'Stop Demo' : 'Demo'}
          </button>

          <button
            type="button"
            onClick={onTapTempo}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-xs font-medium text-white/90 hover:bg-white/20 transition"
            title="Tap repeatedly to set BPM manually"
          >
            <Zap className="h-3.5 w-3.5 text-amber-300" />
            Tap
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleWakeLock}
            className={`rounded-full px-2.5 py-2 text-xs font-medium transition ${
              wakeLockActive
                ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35'
                : 'bg-white/10 text-white/75 hover:bg-white/20'
            }`}
            title="Keep screen awake while lights play"
          >
            {wakeLockActive ? 'Awake On' : 'Keep Awake'}
          </button>

          <button
            type="button"
            onClick={onHideHud}
            className="rounded-full bg-white/10 p-2 text-white/80 hover:bg-white/20 hover:text-white transition"
            title="Pure Room Light Mode (hide UI)"
            aria-label="Hide UI"
          >
            <EyeOff className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="rounded-full bg-white/10 p-2 text-white/80 hover:bg-white/20 hover:text-white transition"
            title="Toggle fullscreen"
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25 transition"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Connect
          </button>
        </div>
      </div>
    </div>
  );
}
