import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioEngine } from './audio/audioEngine';
import { createSilentMetrics } from './audio/beatDetector';
import { ConnectModal, type ModalTab } from './components/ConnectModal';
import { ControlDock } from './components/ControlDock';
import { NowPlayingCard } from './components/NowPlayingCard';
import { StageCanvas } from './components/StageCanvas';
import { StageTypographyOverlay } from './components/StageTypographyOverlay';
import {
  fetchLastFmNowPlaying,
  fetchSpotifyLinkInfo,
  type SearchTrackResult,
} from './services/musicSync';
import {
  clearRoomFromUrl,
  getInitialRoomFromUrl,
  PartySyncClient,
  type PartySyncPacket,
  type PartyStatusSnapshot,
} from './services/partySync';
import type {
  AudioMetrics,
  AudioSourceType,
  ColorPalette,
  LastFmCredentials,
  LightConfig,
  LightMode,
  PartyRole,
  TrackInfo,
  VibeProfile,
} from './types/music';
import {
  extractPaletteFromImageUrl,
  PRESET_PALETTES,
  seedPaletteFromString,
} from './utils/colorExtractor';
import { VIBE_PROFILES } from './utils/vibeProfiles';

const CONFIG_STORAGE_KEY = 'screengroove_v2_config';
const LASTFM_STORAGE_KEY = 'screengroove_lastfm';

const DEFAULT_CONFIG: LightConfig = {
  profile: 'party',
  mode: 'lasers',
  sensitivity: 1.2,
  noiseGate: 0.08,
  intensity: 0.95,
  autoGain: true,
  gentleMode: false,
  paletteLocked: false,
  showArtworkCard: true,
  stageText: {
    enabled: false,
    primaryName: '',
    secondaryTag: '',
    message: '',
    placement: 'center',
    behavior: 'pulse',
    intervalSeconds: 15,
    style: 'brutalist',
  },
};

function loadConfig(): LightConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<LightConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      stageText: {
        ...DEFAULT_CONFIG.stageText,
        ...(parsed.stageText ?? {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadLastFmCreds(): LastFmCredentials {
  try {
    const raw = localStorage.getItem(LASTFM_STORAGE_KEY);
    if (!raw) return { username: '', apiKey: '', pollIntervalMs: 8000 };
    return {
      username: '',
      apiKey: '',
      pollIntervalMs: 8000,
      ...(JSON.parse(raw) as Partial<LastFmCredentials>),
    };
  } catch {
    return { username: '', apiKey: '', pollIntervalMs: 8000 };
  }
}

export function App() {
  const audioEngineRef = useRef<AudioEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new AudioEngine();
  }
  const audioEngine = audioEngineRef.current;

  const partySyncRef = useRef<PartySyncClient | null>(null);
  if (!partySyncRef.current) {
    partySyncRef.current = new PartySyncClient();
  }
  const partySync = partySyncRef.current;

  const [config, setConfig] = useState<LightConfig>(loadConfig);
  const [palette, setPalette] = useState<ColorPalette>(PRESET_PALETTES[0]);
  const [track, setTrack] = useState<TrackInfo | null>(null);
  const [audioSource, setAudioSource] = useState<AudioSourceType>('none');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<AudioMetrics>(() => createSilentMetrics());

  const [partyStatus, setPartyStatus] = useState<PartyStatusSnapshot>({
    connectionMode: 'solo',
    roomCode: '',
    peerCount: 0,
    peerSlot: 0,
    peerTotal: 1,
    latencyMs: 0,
    error: null,
  });
  const [partyRole, setPartyRole] = useState<PartyRole>('sync');

  const [hudVisible, setHudVisible] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ModalTab>('stage');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const [lastFmCreds, setLastFmCreds] = useState<LastFmCredentials>(loadLastFmCreds);
  const [lastFmEnabled, setLastFmEnabled] = useState(
    () => Boolean(loadLastFmCreds().username && loadLastFmCreds().apiKey),
  );
  const [lastFmError, setLastFmError] = useState<string | null>(null);

  const lastTrackSignatureRef = useRef<string>('');
  const lastBroadcastMsRef = useRef<number>(0);
  const configRef = useRef(config);
  const paletteRef = useRef(palette);
  const partyStatusRef = useRef(partyStatus);

  configRef.current = config;
  paletteRef.current = palette;
  partyStatusRef.current = partyStatus;

  useEffect(() => {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  }, [config]);

  // Wire P2P Party Sync callbacks and auto-join ?room=CODE links
  useEffect(() => {
    partySync.setCallbacks({
      onStatusChange: (snap) => setPartyStatus(snap),
      onGuestPacket: (pkt: PartySyncPacket) => {
        setPalette(pkt.palette);
        setConfig((prev) => ({
          ...prev,
          mode: pkt.mode,
          profile: pkt.profile,
          gentleMode: pkt.gentleMode,
          stageText: pkt.stageText,
        }));
      },
    });

    const initialRoom = getInitialRoomFromUrl();
    if (initialRoom) {
      audioEngine.stop();
      setAudioSource('none');
      void partySync.joinAsGuest(initialRoom).catch(() => {
        setModalTab('party');
        setModalOpen(true);
      });
    }

    return () => {
      audioEngine.stop();
      void partySync.leave();
      void wakeLockRef.current?.release();
    };
  }, [audioEngine, partySync]);

  const applyTrackUpdate = useCallback(async (nextTrack: TrackInfo) => {
    setTrack(nextTrack);
    const sig = `${nextTrack.title}|${nextTrack.artist}|${nextTrack.artworkUrl || ''}`;
    if (sig === lastTrackSignatureRef.current) return;
    lastTrackSignatureRef.current = sig;

    if (configRef.current.paletteLocked) return;

    if (nextTrack.artworkUrl) {
      const extracted = await extractPaletteFromImageUrl(nextTrack.artworkUrl, nextTrack.title);
      if (!configRef.current.paletteLocked) {
        setPalette(extracted);
      }
    } else {
      setPalette(seedPaletteFromString(`${nextTrack.title}-${nextTrack.artist}`));
    }
  }, []);

  useEffect(() => {
    if (partyStatus.connectionMode === 'guest') return;
    if (!lastFmEnabled || !lastFmCreds.username || !lastFmCreds.apiKey) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const result = await fetchLastFmNowPlaying(lastFmCreds.username, lastFmCreds.apiKey);
        if (cancelled) return;
        setLastFmError(null);
        if (result) {
          await applyTrackUpdate(result);
        }
      } catch (err) {
        if (!cancelled) {
          setLastFmError(err instanceof Error ? err.message : 'Last.fm sync failed.');
        }
      }
    };

    void poll();
    const id = window.setInterval(() => void poll(), lastFmCreds.pollIntervalMs || 8000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [partyStatus.connectionMode, lastFmEnabled, lastFmCreds, applyTrackUpdate]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!wakeLockActive) return;
    const onVisibility = async () => {
      if (document.visibilityState === 'visible' && 'wakeLock' in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        } catch {
          // Ignore browser refusal
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [wakeLockActive]);

  const sampleCanvasMetrics = useCallback(
    (nowMs: number): AudioMetrics => {
      if (partyStatusRef.current.connectionMode === 'guest') {
        return partySync.sampleGuestMetrics(nowMs);
      }

      const cfg = configRef.current;
      const m = audioEngine.sampleMetrics(nowMs, {
        sensitivity: cfg.sensitivity,
        autoGain: cfg.autoGain,
        gentleMode: cfg.gentleMode,
        noiseGate: cfg.noiseGate,
      });

      if (partyStatusRef.current.connectionMode === 'host' && partyStatusRef.current.peerCount > 0) {
        const forceSend = m.isBeatFrame || m.isSnareFrame || m.isDropFrame;
        if (forceSend || nowMs - lastBroadcastMsRef.current >= 33) {
          lastBroadcastMsRef.current = nowMs;
          partySync.broadcastHostFrame({
            t: Date.now(),
            subBass: m.subBass,
            bass: m.bass,
            mid: m.mid,
            high: m.high,
            energy: m.energy,
            beat: m.beat,
            snare: m.snare,
            buildup: m.buildup,
            drop: m.drop,
            beatPulse: m.isBeatFrame,
            snarePulse: m.isSnareFrame,
            dropPulse: m.isDropFrame,
            bpm: m.bpm,
            mode: cfg.mode,
            profile: cfg.profile,
            intensity: cfg.intensity,
            gentleMode: cfg.gentleMode,
            palette: paletteRef.current,
            stageText: cfg.stageText,
          });
        }
      }

      return m;
    },
    [audioEngine, partySync],
  );

  const handleStartMic = useCallback(async () => {
    if (partyStatusRef.current.connectionMode === 'guest') return;
    setAudioError(null);
    const status = await audioEngine.startMic();
    setAudioSource(status.source);
    if (status.error) {
      setAudioError(status.error);
      setModalTab('audio');
      setModalOpen(true);
    }
  }, [audioEngine]);

  const handleToggleMic = useCallback(() => {
    if (audioSource === 'mic') {
      audioEngine.stop();
      setAudioSource('none');
      setAudioError(null);
    } else {
      void handleStartMic();
    }
  }, [audioEngine, audioSource, handleStartMic]);

  const handleStopAudio = useCallback(() => {
    audioEngine.stop();
    setAudioSource('none');
    setAudioError(null);
  }, [audioEngine]);

  const handleStartPartyHost = useCallback(async () => {
    await partySync.startHost();
  }, [partySync]);

  const handleJoinParty = useCallback(
    async (code: string) => {
      audioEngine.stop();
      setAudioSource('none');
      await partySync.joinAsGuest(code);
    },
    [audioEngine, partySync],
  );

  const handleLeaveParty = useCallback(async () => {
    clearRoomFromUrl();
    setPartyRole('sync');
    await partySync.leave();
  }, [partySync]);

  const handleApplyProfile = useCallback((profileId: VibeProfile) => {
    const found = VIBE_PROFILES.find((p) => p.id === profileId);
    if (!found) return;
    setConfig((prev) => ({
      ...prev,
      ...found.patch,
      stageText:
        profileId === 'club' && prev.stageText.primaryName.trim()
          ? { ...prev.stageText, enabled: true }
          : prev.stageText,
    }));
  }, []);

  const handleToggleWakeLock = useCallback(async () => {
    if (wakeLockActive) {
      await wakeLockRef.current?.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }
    if (!('wakeLock' in navigator)) {
      setAudioError('Screen Wake Lock is not supported in this browser.');
      setModalTab('audio');
      setModalOpen(true);
      return;
    }
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
      wakeLockRef.current.addEventListener('release', () => {
        setWakeLockActive(false);
      });
      setWakeLockActive(true);
    } catch {
      setAudioError('Could not lock screen awake in this browser.');
      setModalTab('audio');
      setModalOpen(true);
    }
  }, [wakeLockActive]);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may not be available on iOS Safari outside Home Screen PWA
    }
  }, []);

  const handleConnectLastFm = useCallback((creds: LastFmCredentials) => {
    localStorage.setItem(LASTFM_STORAGE_KEY, JSON.stringify(creds));
    setLastFmCreds(creds);
    setLastFmError(null);
    setLastFmEnabled(Boolean(creds.username.trim() && creds.apiKey.trim()));
  }, []);

  const handleDisconnectLastFm = useCallback(() => {
    localStorage.removeItem(LASTFM_STORAGE_KEY);
    setLastFmCreds({ username: '', apiKey: '', pollIntervalMs: 8000 });
    setLastFmEnabled(false);
    setLastFmError(null);
  }, []);

  const handleLoadSpotifyLink = useCallback(
    async (url: string) => {
      const info = await fetchSpotifyLinkInfo(url);
      await applyTrackUpdate(info);
    },
    [applyTrackUpdate],
  );

  const handleSelectSearchResult = useCallback(
    async (item: SearchTrackResult) => {
      await applyTrackUpdate({
        title: item.title,
        artist: item.artist,
        album: item.album,
        artworkUrl: item.artworkUrl,
        sourceUrl: item.sourceUrl,
        source: 'spotify-link',
        isPlaying: true,
        updatedAt: Date.now(),
      });
    },
    [applyTrackUpdate],
  );

  const updateConfig = useCallback((patch: Partial<LightConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'h' || e.key === 'H') {
        setHudVisible((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        void handleToggleFullscreen();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMic();
      } else if (e.key >= '1' && e.key <= '6' && partyStatusRef.current.connectionMode !== 'guest') {
        const modeMap: LightMode[] = ['lasers', 'matrix', 'tunnel', 'monolith', 'arena', 'aurora'];
        updateConfig({ mode: modeMap[parseInt(e.key, 10) - 1] });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFullscreen, handleToggleMic, updateConfig]);

  return (
    <main className="relative h-full w-full overflow-hidden select-none">
      <StageCanvas
        sampleMetrics={sampleCanvasMetrics}
        palette={palette}
        config={config}
        zoneRole={partyStatus.connectionMode === 'solo' ? 'sync' : partyRole}
        peerSlot={partyStatus.peerSlot}
        peerTotal={partyStatus.peerTotal}
        onMetricsSample={setMetrics}
        onCanvasTap={() => setHudVisible((v) => !v)}
      />

      <StageTypographyOverlay
        config={config.stageText}
        metrics={metrics}
        palette={palette}
        gentleMode={config.gentleMode}
        hudVisible={hudVisible}
      />

      <NowPlayingCard
        track={track}
        palette={palette}
        audioSource={audioSource}
        partyStatus={partyStatus}
        metrics={metrics}
        visible={hudVisible && config.showArtworkCard}
      />

      <ControlDock
        visible={hudVisible}
        audioSource={audioSource}
        config={config}
        partyStatus={partyStatus}
        isFullscreen={isFullscreen}
        wakeLockActive={wakeLockActive}
        onToggleMic={handleToggleMic}
        onModeChange={(mode) => updateConfig({ mode })}
        onIntensityChange={(intensity) => updateConfig({ intensity })}
        onToggleWakeLock={() => void handleToggleWakeLock()}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onHideHud={() => setHudVisible(false)}
        onOpenModal={(tab = 'stage') => {
          setModalTab(tab);
          setModalOpen(true);
        }}
      />

      {modalOpen && (
        <ConnectModal
          open={modalOpen}
          initialTab={modalTab}
          onClose={() => setModalOpen(false)}
          audioSource={audioSource}
          audioError={audioError}
          metrics={metrics}
          config={config}
          onConfigChange={updateConfig}
          onApplyProfile={handleApplyProfile}
          onStartMic={() => void handleStartMic()}
          onStopAudio={handleStopAudio}
          partyStatus={partyStatus}
          partyRole={partyRole}
          onPartyRoleChange={setPartyRole}
          onStartPartyHost={handleStartPartyHost}
          onJoinParty={handleJoinParty}
          onLeaveParty={handleLeaveParty}
          lastFmCreds={lastFmCreds}
          lastFmConnected={lastFmEnabled}
          lastFmError={lastFmError}
          onConnectLastFm={handleConnectLastFm}
          onDisconnectLastFm={handleDisconnectLastFm}
          onLoadSpotifyLink={handleLoadSpotifyLink}
          onSelectSearchResult={handleSelectSearchResult}
          activePalette={palette}
          onSelectPalette={(nextPalette) => setPalette(nextPalette)}
        />
      )}
    </main>
  );
}

export default App;
