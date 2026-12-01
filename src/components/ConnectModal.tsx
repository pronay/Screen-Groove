import { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Link2,
  Lock,
  Mic,
  Music,
  Palette,
  Radio,
  Search,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import type {
  AudioMetrics,
  AudioSourceType,
  ColorPalette,
  LastFmCredentials,
  LightConfig,
} from '../types/music';
import { PRESET_PALETTES, rgbToCss } from '../utils/colorExtractor';
import { searchTracksItunes, type SearchTrackResult } from '../services/musicSync';

export type ModalTab = 'audio' | 'lastfm' | 'link' | 'theme';

interface ConnectModalProps {
  open: boolean;
  initialTab?: ModalTab;
  onClose: () => void;
  audioSource: AudioSourceType;
  audioError: string | null;
  metrics: AudioMetrics;
  config: LightConfig;
  onConfigChange: (patch: Partial<LightConfig>) => void;
  onStartMic: () => void;
  onStopAudio: () => void;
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
  initialTab = 'audio',
  onClose,
  audioSource,
  audioError,
  metrics,
  config,
  onConfigChange,
  onStartMic,
  onStopAudio,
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

  if (!open) return null;

  const isSecure = typeof window !== 'undefined' ? window.isSecureContext : true;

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

  const tabs: Array<{ id: ModalTab; label: string }> = [
    { id: 'audio', label: 'Audio & Mic' },
    { id: 'lastfm', label: 'Spotify Free' },
    { id: 'link', label: 'Link / Search' },
    { id: 'theme', label: 'Colors & Safety' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/65 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-[#10101a]/95 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Screen Groove Settings</h2>
            <p className="text-xs text-white/60">
              Sync Spotify song colors and room beat detection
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

        {/* Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 px-4 py-2.5">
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

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          {tab === 'audio' && (
            <div className="space-y-4">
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
                onClick={audioSource === 'mic' ? onStopAudio : onStartMic}
                className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                  audioSource === 'mic'
                    ? 'border-emerald-400/60 bg-emerald-500/15'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="rounded-xl bg-emerald-400/20 p-2.5 text-emerald-300">
                  <Mic className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-white">
                    {audioSource === 'mic' ? 'Microphone Listening — Tap to Stop' : 'Start Live Microphone'}
                  </div>
                  <div className="text-xs text-white/60">
                    Reacts in real time to music playing from your phone or room speakers
                  </div>
                </div>
              </button>

              {/* Tuning Sliders */}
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
                      Lights stay still when the bar is left of the yellow Noise Gate line.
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

          {tab === 'lastfm' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3.5 text-xs leading-relaxed text-emerald-100">
                <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-emerald-300">
                  <Radio className="h-4 w-4" />
                  Automatic Spotify Free Sync via Last.fm
                </div>
                <p className="text-white/80">
                  Link your Spotify account to a free <strong>Last.fm</strong> account so Screen
                  Groove automatically picks up each song and its album cover colors:
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-white/75">
                  <li>
                    Open{' '}
                    <a
                      href="https://www.last.fm/settings/applications"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-emerald-300 underline"
                    >
                      Last.fm Applications <ExternalLink className="h-3 w-3" />
                    </a>{' '}
                    and click <strong>Connect</strong> next to <em>Spotify Scrobbling</em>.
                  </li>
                  <li>
                    Get a free API key at{' '}
                    <a
                      href="https://www.last.fm/api/account/create"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-emerald-300 underline"
                    >
                      last.fm/api/account/create <ExternalLink className="h-3 w-3" />
                    </a>
                    .
                  </li>
                  <li>Enter your username and API key below (saved locally in your browser).</li>
                </ol>
              </div>

              {lastFmError && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{lastFmError}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-white/70">Last.fm Username</label>
                  <input
                    type="text"
                    value={lfmUser}
                    onChange={(e) => setLfmUser(e.target.value)}
                    placeholder="e.g. your_lastfm_name"
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-white/70">Last.fm API Key</label>
                  <input
                    type="password"
                    value={lfmKey}
                    onChange={(e) => setLfmKey(e.target.value)}
                    placeholder="Paste 32-character Last.fm API key"
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-white/70">
                    Check every {Math.round(lfmPoll / 1000)} seconds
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
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onConnectLastFm({ username: lfmUser, apiKey: lfmKey, pollIntervalMs: lfmPoll })
                  }
                  className="flex-1 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-black hover:bg-emerald-300 transition"
                >
                  {lastFmConnected ? 'Update & Re-Sync Now' : 'Start Live Spotify Sync'}
                </button>
                {lastFmConnected && (
                  <button
                    type="button"
                    onClick={onDisconnectLastFm}
                    className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/20 transition"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'link' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs text-white/75">
                On Spotify mobile, tap <em>Share → Copy Link</em> on any track, album, or playlist
                and paste it here to extract its cover colors — or search any song below.
              </div>

              {linkError && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{linkError}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs text-white/70">Paste Spotify Share Link</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={spotifyLinkInput}
                    onChange={(e) => setSpotifyLinkInput(e.target.value)}
                    placeholder="https://open.spotify.com/track/..."
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={linkLoading || !spotifyLinkInput.trim()}
                    onClick={() => void handleLoadLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-45"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {linkLoading ? 'Loading...' : 'Sync'}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="block text-xs text-white/70">Or Search Song / Artist</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSearch();
                    }}
                    placeholder="e.g. Blinding Lights The Weeknd"
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={searching || !searchQuery.trim()}
                    onClick={() => void handleSearch()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-45"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {searching ? '...' : 'Search'}
                  </button>
                </div>

                {searchResults.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 pt-2">
                    {searchResults.map((item, index) => (
                      <button
                        key={`${item.title}-${index}`}
                        type="button"
                        onClick={() => void onSelectSearchResult(item)}
                        className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2 text-left hover:bg-white/15 transition"
                      >
                        {item.artworkUrl ? (
                          <img
                            src={item.artworkUrl}
                            alt={item.title}
                            className="h-10 w-10 rounded-lg object-cover"
                            crossOrigin="anonymous"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10">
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
                  Preset Room Palettes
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
                  <span>Gentle Mode (smooth transitions, limits sharp beat flashes)</span>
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
