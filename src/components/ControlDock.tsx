import {
  EyeOff,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Radio,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import type { AudioSourceType, AutoCycleSetting, LightConfig, LightMode } from '../types/music';
import type { PartyStatusSnapshot } from '../services/partySync';
import { EFFECTS_LIBRARY } from '../utils/vibeProfiles';
import type { ModalTab } from './ConnectModal';

interface ControlDockProps {
  visible: boolean;
  audioSource: AudioSourceType;
  config: LightConfig;
  partyStatus: PartyStatusSnapshot;
  isFullscreen: boolean;
  wakeLockActive: boolean;
  onToggleMic: () => void;
  onModeChange: (mode: LightMode) => void;
  onCycleAutoMode: () => void;
  onIntensityChange: (intensity: number) => void;
  onToggleWakeLock: () => void;
  onToggleFullscreen: () => void;
  onHideHud: () => void;
  onOpenModal: (tab?: ModalTab) => void;
}

const AUTO_CYCLE_LABEL: Record<AutoCycleSetting, string> = {
  off: 'Auto: Off',
  drops: 'Auto: Drops',
  '30s': 'Auto: 30s',
};

export function ControlDock({
  visible,
  audioSource,
  config,
  partyStatus,
  isFullscreen,
  wakeLockActive,
  onToggleMic,
  onModeChange,
  onCycleAutoMode,
  onIntensityChange,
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
  const isGuest = partyStatus.connectionMode === 'guest';
  const isHost = partyStatus.connectionMode === 'host';

  return (
    <div
      className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex w-[min(95vw,700px)] -translate-x-1/2 flex-col gap-2.5 rounded-3xl border border-white/15 bg-black/55 p-3 backdrop-blur-2xl shadow-2xl sm:bottom-6 sm:p-3.5"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Row: Scrollable 14 Effects + All FX button + Desktop Brightness */}
      <div className="flex items-center justify-between gap-2">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => onOpenModal('effects')}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 transition"
            title="Browse all 14 effects and sharpness controls"
          >
            <Sparkles className="h-3 w-3" />
            14 FX
          </button>

          {EFFECTS_LIBRARY.map((m) => {
            const active = config.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={isGuest}
                onClick={() => onModeChange(m.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-white text-black shadow-md'
                    : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                } ${isGuest ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="hidden shrink-0 items-center gap-2 pl-2 sm:flex">
          <Sun className="h-3.5 w-3.5 text-white/70" />
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={config.intensity}
            onChange={(e) => onIntensityChange(parseFloat(e.target.value))}
            className="sg-range w-20"
            aria-label="Room brightness"
          />
        </div>
      </div>

      {/* Bottom Row: Audio / Party / Auto-Cycle + Display Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isGuest ? (
            <button
              type="button"
              onClick={() => onOpenModal('party')}
              className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-400/45 bg-fuchsia-500/25 px-3.5 py-2 text-xs font-semibold text-fuchsia-100 hover:bg-fuchsia-500/35 transition"
            >
              <Radio className="h-3.5 w-3.5 text-fuchsia-300 animate-pulse" />
              Party Synced{partyStatus.latencyMs > 0 ? ` (${partyStatus.latencyMs}ms)` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMic}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                isMicActive
                  ? 'bg-emerald-400 text-black shadow-[0_0_20px_rgba(52,211,153,0.45)]'
                  : 'bg-white text-black hover:bg-white/90'
              }`}
            >
              {isMicActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              {isMicActive ? 'Mic Live' : 'Start Mic'}
            </button>
          )}

          {!isGuest && (
            <button
              type="button"
              onClick={onCycleAutoMode}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-2 text-xs font-medium transition ${
                config.autoCycle !== 'off'
                  ? 'border border-sky-400/40 bg-sky-500/20 text-sky-200'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
              title="Automatically switch effects on drops or every 30s"
            >
              <Shuffle className="h-3 w-3" />
              {AUTO_CYCLE_LABEL[config.autoCycle]}
            </button>
          )}

          {isHost && (
            <button
              type="button"
              onClick={() => onOpenModal('party')}
              className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/20 px-2.5 py-2 text-xs font-medium text-fuchsia-100 hover:bg-fuchsia-500/30 transition"
            >
              <Users className="h-3.5 w-3.5 text-fuchsia-300" />
              {partyStatus.roomCode} · {partyStatus.peerCount + 1}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleWakeLock}
            className={`rounded-full px-2.5 py-2 text-xs font-medium transition ${
              wakeLockActive
                ? 'border border-amber-300/35 bg-amber-400/20 text-amber-200'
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
            onClick={() => onOpenModal('effects')}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25 transition"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Stage & Sync
          </button>
        </div>
      </div>
    </div>
  );
}
