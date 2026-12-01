import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  Mic,
  Music,
  Palette,
  QrCode,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Type,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type {
  AudioMetrics,
  AudioSourceType,
  AutoCycleSetting,
  ColorPalette,
  LastFmCredentials,
  LightConfig,
  PartyRole,
  StageTextBehavior,
  StageTextConfig,
  StageTextPlacement,
  StageTextStyle,
  VibeProfile,
} from '../types/music';
import { PRESET_PALETTES, rgbToCss } from '../utils/colorExtractor';
import { EFFECT_CATEGORIES, EFFECTS_LIBRARY, VIBE_PROFILES } from '../utils/vibeProfiles';
import { searchTracksItunes, type SearchTrackResult } from '../services/musicSync';
import {
  generateQrDataUrl,
  getRoomJoinUrl,
  PARTY_ROLE_LABELS,
  type PartyStatusSnapshot,
} from '../services/partySync';

export type ModalTab = 'effects' | 'stage' | 'party' | 'audio' | 'spotify' | 'theme';

interface ConnectModalProps {
  open: boolean;
  initialTab?: ModalTab;
  onClose: () => void;
  audioSource: AudioSourceType;
  audioError: string | null;
  metrics: AudioMetrics;
  config: LightConfig;
  onConfigChange: (patch: Partial<LightConfig>) => void;
  onApplyProfile: (profile: VibeProfile) => void;
  onStartMic: () => void;
  onStopAudio: () => void;
  partyStatus: PartyStatusSnapshot;
  partyRole: PartyRole;
  onPartyRoleChange: (role: PartyRole) => void;
  onStartPartyHost: () => Promise<void>;
  onJoinParty: (code: string) => Promise<void>;
  onLeaveParty: () => Promise<void>;
  lastFmCreds: LastFmCredentials;
  lastFmConnected: boolean;
  lastFmError: string | null;
  onConnectLastFm: (creds: LastFmCredentials) => void;
  onDisconnectLastFm: () => void;
  onLoadSpotifyLink: (url: string) => Promise<void>;
  onSelectSearchResult: (item: SearchTrackResult) => Promise<void>;
  activePalette: ColorPalette;
  onSelectPalette: (palette: ColorPalette) => void;
}

export function ConnectModal({
  open,
  initialTab = 'stage',
  onClose,
  audioSource,
  audioError,
  metrics,
  config,
  onConfigChange,
  onApplyProfile,
  onStartMic,
  onStopAudio,
  partyStatus,
  partyRole,
  onPartyRoleChange,
  onStartPartyHost,
  onJoinParty,
  onLeaveParty,
  lastFmCreds,
  lastFmConnected,
  lastFmError,
  onConnectLastFm,
  onDisconnectLastFm,
  onLoadSpotifyLink,
  onSelectSearchResult,
  activePalette,
  onSelectPalette,
}: ConnectModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [lfmUser, setLfmUser] = useState(lastFmCreds.username);
  const [lfmKey, setLfmKey] = useState(lastFmCreds.apiKey);
  const [lfmPoll, setLfmPoll] = useState(lastFmCreds.pollIntervalMs || 8000);

  const [spotifyLinkInput, setSpotifyLinkInput] = useState('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchTrackResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [partyBusy, setPartyBusy] = useState(false);
  const [partyLocalErr, setPartyLocalErr] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (partyStatus.connectionMode === 'host' && partyStatus.roomCode) {
      const joinUrl = getRoomJoinUrl(partyStatus.roomCode);
      void generateQrDataUrl(joinUrl).then(setQrDataUrl).catch(() => setQrDataUrl(''));
    } else {
      setQrDataUrl('');
    }
  }, [partyStatus.connectionMode, partyStatus.roomCode]);

  if (!open) return null;

  const isSecure = typeof window !== 'undefined' ? window.isSecureContext : true;
  const isGuest = partyStatus.connectionMode === 'guest';
  const isHost = partyStatus.connectionMode === 'host';

  const updateStageText = (patch: Partial<StageTextConfig>) => {
    onConfigChange({
      stageText: { ...config.stageText, ...patch },
    });
  };

  const handleLoadLink = async () => {
    setLinkError(null);
    setLinkLoading(true);
    try {
      await onLoadSpotifyLink(spotifyLinkInput);
      setSpotifyLinkInput('');
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Failed to load Spotify link.');
    } finally {
      setLinkLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setLinkError(null);
    setSearching(true);
    try {
      const results = await searchTracksItunes(searchQuery, 6);
      setSearchResults(results);
      if (results.length === 0) {
        setLinkError('No matching tracks found.');
      }
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!partyStatus.roomCode) return;
    try {
      await navigator.clipboard.writeText(getRoomJoinUrl(partyStatus.roomCode));
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in non-focused context
    }
  };

  const tabs: Array<{ id: ModalTab; label: string }> = [
    { id: 'effects', label: 'Effects (14)' },
    { id: 'stage', label: 'Stage & DJ' },
    { id: 'party', label: 'Party Sync' },
    { id: 'audio', label: 'Audio & Mic' },
    { id: 'spotify', label: 'Spotify' },
    { id: 'theme', label: 'Colors & Safety' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-[#0e0e18]/95 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Screen Groove Stage & Sync</h2>
            <p className="text-xs text-white/60">
              Home lounge, multi-device house party, or club DJ backdrop
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-2 text-white/75 hover:bg-white/20 hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto border-b border-white/10 px-4 py-2.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                tab === item.id
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white/75 hover:bg-white/15 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          {tab === 'effects' && (
            <div className="space-y-4">
              {/* Sharpness & Auto-Cycle Controls */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-white/85">
                      Edge Sharpness (Vector Crisp ↔ Club Haze)
                    </span>
                    <span className="font-mono text-white">
                      {Math.round(config.sharpness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.05}
                    value={config.sharpness}
                    onChange={(e) => onConfigChange({ sharpness: parseFloat(e.target.value) })}
                    className="sg-range w-full"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-white/80">Auto-Cycle Effects</span>
                  <div className="flex gap-1.5">
                    {(['off', 'drops', '30s'] as AutoCycleSetting[]).map((setting) => (
                      <button
                        key={setting}
                        type="button"
                        disabled={isGuest}
                        onClick={() => onConfigChange({ autoCycle: setting })}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                          config.autoCycle === setting
                            ? 'bg-sky-400 text-black'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        } ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {setting === 'off' ? 'Manual' : setting === 'drops' ? 'On Drops' : 'Every 30s'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {EFFECT_CATEGORIES.map((cat) => (
                <div key={cat.id} className="space-y-2">
                  <div className="text-xs font-semibold tracking-wide text-white/75 uppercase">
                    {cat.label}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {EFFECTS_LIBRARY.filter((fx) => fx.category === cat.id).map((fx) => {
                      const active = config.mode === fx.id;
                      return (
                        <button
                          key={fx.id}
                          type="button"
                          disabled={isGuest}
                          onClick={() => onConfigChange({ mode: fx.id })}
                          className={`rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-white bg-white/15 shadow-md'
                              : 'border-white/10 bg-white/5 hover:bg-white/10'
                          } ${isGuest ? 'opacity-60 cursor-not-allowed' : ''}`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-white">{fx.label}</span>
                            {active && (
                              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-black">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] leading-snug text-white/60">
                            {fx.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'stage' && (
            <div className="space-y-4">
              {/* Vibe Profiles */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white/80">
                  <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
                  Vibe Profiles
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {VIBE_PROFILES.map((vp) => {
                    const active = config.profile === vp.id;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        disabled={isGuest}
                        onClick={() => onApplyProfile(vp.id)}
                        className={`rounded-2xl border p-3 text-left transition ${
                          active
                            ? 'border-white bg-white/15'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        } ${isGuest ? 'opacity-60 cursor-not-allowed' : ''}`}
                      >
                        <div className="text-xs font-semibold text-white">{vp.label}</div>
                        <div className="mt-1 text-[11px] leading-snug text-white/60">
                          {vp.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* DJ / Host Name & Message Overlay */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Type className="h-4 w-4 text-sky-300" />
                    DJ / Host Name & Stage Message
                  </div>
                  <input
                    type="checkbox"
                    disabled={isGuest}
                    checked={config.stageText.enabled}
                    onChange={(e) => updateStageText({ enabled: e.target.checked })}
                    className="h-4 w-4 accent-fuchsia-400"
                    aria-label="Enable DJ and Host stage text"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-white/65">
                      DJ / Host Name
                    </label>
                    <input
                      type="text"
                      disabled={isGuest}
                      value={config.stageText.primaryName}
                      onChange={(e) => updateStageText({ primaryName: e.target.value })}
                      placeholder="e.g. DJ ARYA or ROHAN'S"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-white/65">
                      Venue / Tag (Optional)
                    </label>
                    <input
                      type="text"
                      disabled={isGuest}
                      value={config.stageText.secondaryTag}
                      onChange={(e) => updateStageText({ secondaryTag: e.target.value })}
                      placeholder="e.g. CLUB NOVA · LIVE"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-white/65">
                    Custom Message / Shoutout
                  </label>
                  <input
                    type="text"
                    disabled={isGuest}
                    value={config.stageText.message}
                    onChange={(e) => updateStageText({ message: e.target.value })}
                    placeholder="e.g. HANDS UP · WELCOME TO THE GROOVE"
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-white/65">Placement</label>
                    <select
                      disabled={isGuest}
                      value={config.stageText.placement}
                      onChange={(e) =>
                        updateStageText({ placement: e.target.value as StageTextPlacement })
                      }
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-2.5 py-2 text-xs text-white focus:outline-none"
                    >
                      <option value="center">Center Stage</option>
                      <option value="top">Top Banner</option>
                      <option value="bottom">Lower Third</option>
                      <option value="auto">Auto Rotate</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-white/65">Animation</label>
                    <select
                      disabled={isGuest}
                      value={config.stageText.behavior}
                      onChange={(e) =>
                        updateStageText({ behavior: e.target.value as StageTextBehavior })
                      }
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-2.5 py-2 text-xs text-white focus:outline-none"
                    >
                      <option value="pulse">Beat Pulse</option>
                      <option value="interval">Interval & Drop Reveal</option>
                      <option value="steady">Steady Glow</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-white/65">Style</label>
                    <select
                      disabled={isGuest}
                      value={config.stageText.style}
                      onChange={(e) =>
                        updateStageText({ style: e.target.value as StageTextStyle })
                      }
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-2.5 py-2 text-xs text-white focus:outline-none"
                    >
                      <option value="brutalist">Brutalist Club</option>
                      <option value="neon">Neon Glow</option>
                      <option value="glass">Minimal Glass</option>
                    </select>
                  </div>
                </div>

                {config.stageText.behavior === 'interval' && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/75">Appear Every</span>
                      <span className="font-mono text-white">
                        {config.stageText.intervalSeconds}s (plus Drops)
                      </span>
                    </div>
                    <input
                      type="range"
                      disabled={isGuest}
                      min={10}
                      max={30}
                      step={5}
                      value={config.stageText.intervalSeconds}
                      onChange={(e) =>
                        updateStageText({ intervalSeconds: parseInt(e.target.value, 10) })
                      }
                      className="sg-range w-full"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'party' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-fuchsia-400/25 bg-fuchsia-500/10 p-3.5 text-xs leading-relaxed text-fuchsia-100">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-fuchsia-300">
                  <Users className="h-4 w-4" />
                  Multi-Device House Party & Club Wall Sync
                </div>
                Sync multiple phones, laptops, and TVs together over WebRTC. Only the Host runs
                the microphone — guest screens mirror the beat, drops, and colors automatically.
              </div>

              {(partyLocalErr || partyStatus.error) && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{partyLocalErr || partyStatus.error}</span>
                </div>
              )}

              {partyStatus.connectionMode === 'solo' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <QrCode className="h-4 w-4 text-fuchsia-300" />
                      Host a Party Room
                    </div>
                    <p className="text-[11px] text-white/65">
                      Create a room code and QR code for nearby phones or TVs to join.
                    </p>
                    <button
                      type="button"
                      disabled={partyBusy}
                      onClick={() => {
                        setPartyLocalErr(null);
                        setPartyBusy(true);
                        void onStartPartyHost()
                          .catch((err) =>
                            setPartyLocalErr(
                              err instanceof Error ? err.message : 'Could not host room.',
                            ),
                          )
                          .finally(() => setPartyBusy(false));
                      }}
                      className="w-full rounded-xl bg-fuchsia-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-fuchsia-400 disabled:opacity-50 transition"
                    >
                      {partyBusy ? 'Starting Room...' : 'Start Party Room'}
                    </button>
                  </div>

                  <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Radio className="h-4 w-4 text-sky-300" />
                      Join Existing Room
                    </div>
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Code e.g. ABC-234"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-mono uppercase text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={partyBusy || joinCodeInput.trim().length < 3}
                      onClick={() => {
                        setPartyLocalErr(null);
                        setPartyBusy(true);
                        void onJoinParty(joinCodeInput)
                          .catch((err) =>
                            setPartyLocalErr(
                              err instanceof Error ? err.message : 'Could not join room.',
                            ),
                          )
                          .finally(() => setPartyBusy(false));
                      }}
                      className="w-full rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-45 transition"
                    >
                      {partyBusy ? 'Connecting...' : 'Join Room'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 rounded-2xl border border-fuchsia-400/35 bg-white/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-fuchsia-300">
                        {isHost ? 'Hosting Party Room' : 'Synced to Party Room'}
                      </div>
                      <div className="mt-0.5 font-mono text-xl font-bold tracking-wider text-white">
                        {partyStatus.roomCode}
                      </div>
                      <div className="text-[11px] text-white/65">
                        {partyStatus.peerCount + 1} device
                        {partyStatus.peerCount + 1 === 1 ? '' : 's'} connected
                        {isGuest && partyStatus.latencyMs > 0
                          ? ` · ${partyStatus.latencyMs} ms offset`
                          : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onLeaveParty()}
                      className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20 transition"
                    >
                      {isHost ? 'End Room' : 'Leave Room'}
                    </button>
                  </div>

                  {isHost && qrDataUrl && (
                    <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-black/40 p-4 sm:flex-row">
                      <img
                        src={qrDataUrl}
                        alt="Scan QR code to join Screen Groove party room"
                        className="h-32 w-32 rounded-xl border border-white/15"
                      />
                      <div className="flex-1 space-y-2 text-center sm:text-left">
                        <div className="text-xs font-semibold text-white">
                          Scan with any phone camera to sync
                        </div>
                        <p className="text-[11px] text-white/65">
                          Guests open the hosted HTTPS link and match your beats, drops, and colors.
                        </p>
                        <div className="truncate rounded-lg bg-black/50 px-2.5 py-1 font-mono text-[10px] text-sky-300">
                          {getRoomJoinUrl(partyStatus.roomCode)}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition"
                        >
                          {copiedLink ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedLink ? 'Invite Link Copied' : 'Copy Invite Link'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Spatial Role Selector for Multi-Screen Rooms */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-white/80">
                      This Screen&apos;s Position / Fixture Role
                    </label>
                    <select
                      value={partyRole}
                      onChange={(e) => onPartyRoleChange(e.target.value as PartyRole)}
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2.5 text-xs text-white focus:outline-none"
                    >
                      {(Object.keys(PARTY_ROLE_LABELS) as PartyRole[]).map((roleKey) => (
                        <option key={roleKey} value={roleKey}>
                          {PARTY_ROLE_LABELS[roleKey]}
                        </option>
                      ))}
                    </select>
                    {partyRole === 'chase' && (
                      <div className="text-[11px] text-white/60">
                        Assigned fixture slot #{partyStatus.peerSlot + 1} of{' '}
                        {partyStatus.peerTotal} connected screens.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-4">
              {isGuest && (
                <div className="rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/10 p-3 text-xs text-fuchsia-100">
                  Your screen is synced to the Host&apos;s audio right now. Leave the Party Room to
                  use your own microphone.
                </div>
              )}

              {!isSecure && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <strong>HTTPS required for phone mic:</strong> Mobile browsers block microphone
                    access on plain HTTP addresses. Open Screen Groove over HTTPS (or localhost on
                    PC).
                  </div>
                </div>
              )}

              {audioError && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{audioError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isGuest}
                onClick={audioSource === 'mic' ? onStopAudio : onStartMic}
                className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                  audioSource === 'mic'
                    ? 'border-emerald-400/60 bg-emerald-500/15'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                } ${isGuest ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div className="rounded-xl bg-emerald-400/20 p-2.5 text-emerald-300">
                  <Mic className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-white">
                    {audioSource === 'mic'
                      ? 'Microphone Listening — Tap to Stop'
                      : 'Start Live Microphone'}
                  </div>
                  <div className="text-xs text-white/60">
                    Detects kicks, snares, buildups, and drops from speakers or club PA
                  </div>
                </div>
              </button>

              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                {audioSource === 'mic' && (
                  <div className="space-y-1.5 pb-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/80">Live Input Level vs Noise Gate</span>
                      <span className="font-mono text-white/80">
                        {Math.round(metrics.peakLevel * 100)}%
                      </span>
                    </div>
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-black/50">
                      <div
                        className={`h-full transition-all duration-75 ${
                          metrics.peakLevel > config.noiseGate ? 'bg-emerald-400' : 'bg-white/35'
                        }`}
                        style={{ width: `${Math.min(100, Math.round(metrics.peakLevel * 100))}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                        style={{ left: `${Math.min(100, Math.round(config.noiseGate * 100))}%` }}
                        title="Noise Gate threshold"
                      />
                    </div>
                    <div className="text-[11px] text-white/55">
                      Lights stay calm when the bar is left of the yellow Noise Gate line.
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">Silence / Noise Gate</span>
                    <span className="font-mono text-white">
                      {Math.round(config.noiseGate * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.02}
                    max={0.28}
                    step={0.01}
                    value={config.noiseGate}
                    onChange={(e) => onConfigChange({ noiseGate: parseFloat(e.target.value) })}
                    className="sg-range w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">Beat & Mic Sensitivity</span>
                    <span className="font-mono text-white">{config.sensitivity.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.05}
                    value={config.sensitivity}
                    onChange={(e) => onConfigChange({ sensitivity: parseFloat(e.target.value) })}
                    className="sg-range w-full"
                  />
                </div>

                <label className="flex items-center justify-between pt-1 text-xs text-white/85">
                  <span>Auto-Gain Leveling (adapts to quiet or loud rooms)</span>
                  <input
                    type="checkbox"
                    checked={config.autoGain}
                    onChange={(e) => onConfigChange({ autoGain: e.target.checked })}
                    className="h-4 w-4 accent-emerald-400"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'spotify' && (
            <div className="space-y-4">
              {/* Paste Link / Search */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs font-semibold text-white">
                  Instant Song / Playlist Color Sync
                </div>
                {linkError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{linkError}</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={spotifyLinkInput}
                    onChange={(e) => setSpotifyLinkInput(e.target.value)}
                    placeholder="Paste Spotify Share Link (open.spotify.com/...)"
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={linkLoading || !spotifyLinkInput.trim()}
                    onClick={() => void handleLoadLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black disabled:opacity-45"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {linkLoading ? '...' : 'Sync'}
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSearch();
                    }}
                    placeholder="Or search song / artist..."
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={searching || !searchQuery.trim()}
                    onClick={() => void handleSearch()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-45"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {searching ? '...' : 'Search'}
                  </button>
                </div>

                {searchResults.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 pt-1">
                    {searchResults.map((item, index) => (
                      <button
                        key={`${item.title}-${index}`}
                        type="button"
                        onClick={() => void onSelectSearchResult(item)}
                        className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 p-2 text-left hover:bg-white/10 transition"
                      >
                        {item.artworkUrl ? (
                          <img
                            src={item.artworkUrl}
                            alt={item.title}
                            className="h-9 w-9 rounded-lg object-cover"
                            crossOrigin="anonymous"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
                            <Music className="h-4 w-4 text-white/60" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-white">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-white/60">
                            {item.artist}
                            {item.album ? ` · ${item.album}` : ''}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Automatic Last.fm Spotify Free Sync */}
              <div className="space-y-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Radio className="h-4 w-4" />
                  Automatic Spotify Free Sync (via Last.fm)
                </div>
                <p className="text-[11px] leading-relaxed text-white/75">
                  Connect Spotify in{' '}
                  <a
                    href="https://www.last.fm/settings/applications"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-emerald-300 underline"
                  >
                    Last.fm Applications <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  and generate a free key at{' '}
                  <a
                    href="https://www.last.fm/api/account/create"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-emerald-300 underline"
                  >
                    last.fm/api/account/create <ExternalLink className="h-3 w-3" />
                  </a>
                  .
                </p>

                {lastFmError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 p-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{lastFmError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={lfmUser}
                    onChange={(e) => setLfmUser(e.target.value)}
                    placeholder="Last.fm Username"
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                  <input
                    type="password"
                    value={lfmKey}
                    onChange={(e) => setLfmKey(e.target.value)}
                    placeholder="Last.fm API Key"
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-white/70">
                    Poll every {Math.round(lfmPoll / 1000)}s
                  </label>
                  <input
                    type="range"
                    min={4000}
                    max={20000}
                    step={2000}
                    value={lfmPoll}
                    onChange={(e) => setLfmPoll(parseInt(e.target.value, 10))}
                    className="sg-range w-full"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onConnectLastFm({ username: lfmUser, apiKey: lfmKey, pollIntervalMs: lfmPoll })
                    }
                    className="flex-1 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-semibold text-black hover:bg-emerald-300 transition"
                  >
                    {lastFmConnected ? 'Update & Re-Sync' : 'Start Auto Sync'}
                  </button>
                  {lastFmConnected && (
                    <button
                      type="button"
                      onClick={onDisconnectLastFm}
                      className="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'theme' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <div className="flex items-center gap-2.5">
                  {config.paletteLocked ? (
                    <Lock className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Unlock className="h-4 w-4 text-white/70" />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-white">Lock Current Colors</div>
                    <div className="text-[11px] text-white/60">
                      Prevent song changes from overriding your chosen palette
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.paletteLocked}
                  onChange={(e) => onConfigChange({ paletteLocked: e.target.checked })}
                  className="h-4 w-4 accent-amber-400"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-white/75">
                  <Palette className="h-3.5 w-3.5" />
                  Preset Stage Palettes
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {PRESET_PALETTES.map((preset) => {
                    const selected = activePalette.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPalette(preset)}
                        className={`rounded-2xl border p-3 text-left transition ${
                          selected
                            ? 'border-white bg-white/15'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="mb-2 flex gap-1.5">
                          {[preset.primary, preset.secondary, preset.tertiary].map((c, idx) => (
                            <span
                              key={idx}
                              className="h-4 w-4 rounded-full border border-white/20"
                              style={{ backgroundColor: rgbToCss(c) }}
                            />
                          ))}
                        </div>
                        <div className="text-xs font-medium text-white">{preset.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-sky-300" />
                  Comfort & Display Options
                </div>

                <label className="flex items-center justify-between text-xs text-white/80">
                  <span>Gentle Mode (limits sharp strobes and drop flashes)</span>
                  <input
                    type="checkbox"
                    checked={config.gentleMode}
                    onChange={(e) => onConfigChange({ gentleMode: e.target.checked })}
                    className="h-4 w-4 accent-sky-400"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-white/80">
                  <span>Show floating Now Playing card</span>
                  <input
                    type="checkbox"
                    checked={config.showArtworkCard}
                    onChange={(e) => onConfigChange({ showArtworkCard: e.target.checked })}
                    className="h-4 w-4 accent-sky-400"
                  />
                </label>

                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">Room Brightness</span>
                    <span className="font-mono text-white">
                      {Math.round(config.intensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={config.intensity}
                    onChange={(e) => onConfigChange({ intensity: parseFloat(e.target.value) })}
                    className="sg-range w-full"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
