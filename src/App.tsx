import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioEngine } from './audio/audioEngine';
import { createIdleMetrics } from './audio/beatDetector';
import { ConnectModal, type ModalTab } from './components/ConnectModal';
import { ControlDock } from './components/ControlDock';
import { LightCanvas } from './components/LightCanvas';
import { NowPlayingCard } from './components/NowPlayingCard';
import {
  clearStoredSpotifyTokens,
  fetchLastFmNowPlaying,
  fetchSpotifyCurrentlyPlaying,
  fetchSpotifyLinkInfo,
  handleSpotifyOAuthCallback,
  loadStoredSpotifyTokens,
  startSpotifyPkceLogin,
  type SearchTrackResult,
  type SpotifyTokenBundle,
} from './services/musicSync';
import type {
  AudioMetrics,
  AudioSourceType,
  ColorPalette,
  LastFmCredentials,
  LightConfig,
  LightMode,
  TrackInfo,
} from './types/music';
import {
  extractPaletteFromImageUrl,
  PRESET_PALETTES,
  seedPaletteFromString,
} from './utils/colorExtractor';

const CONFIG_STORAGE_KEY = 'luminasync_config';
const LASTFM_STORAGE_KEY = 'luminasync_lastfm';
const SPOTIFY_CLIENT_ID_KEY = 'luminasync_spotify_client_id';

const DEFAULT_CONFIG: LightConfig = {
  mode: 'aurora',
  sensitivity: 1.15,
  noiseGate: 0.08,
  intensity: 0.9,
  autoGain: true,
  gentleMode: false,
  paletteLocked: false,
  showArtworkCard: true,
  autoHideHud: false,
};

function loadConfig(): LightConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<LightConfig>) };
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

  const [config, setConfig] = useState<LightConfig>(loadConfig);
  const [palette, setPalette] = useState<ColorPalette>(PRESET_PALETTES[0]);
  const [track, setTrack] = useState<TrackInfo | null>(null);
  const [audioSource, setAudioSource] = useState<AudioSourceType>('none');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<AudioMetrics>(() => createIdleMetrics(0));

  const [hudVisible, setHudVisible] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ModalTab>('audio');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const [lastFmCreds, setLastFmCreds] = useState<LastFmCredentials>(loadLastFmCreds);
  const [lastFmEnabled, setLastFmEnabled] = useState(
    () => Boolean(loadLastFmCreds().username && loadLastFmCreds().apiKey),
  );
  const [lastFmError, setLastFmError] = useState<string | null>(null);

  const [spotifyClientId, setSpotifyClientId] = useState(
    () => localStorage.getItem(SPOTIFY_CLIENT_ID_KEY) || '',
  );
  const [spotifyTokens, setSpotifyTokens] = useState<SpotifyTokenBundle | null>(
    loadStoredSpotifyTokens,
  );
  const [spotifyError, setSpotifyError] = useState<string | null>(null);

  const lastTrackSignatureRef = useRef<string>('');
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    return () => {
      audioEngine.stop();
      void wakeLockRef.current?.release();
    };
  }, [audioEngine]);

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

  // Handle Spotify PKCE callback on redirect
  useEffect(() => {
    void (async () => {
      try {
        const tokens = await handleSpotifyOAuthCallback();
        if (tokens) {
          setSpotifyTokens(tokens);
          setSpotifyClientId(tokens.clientId);
          localStorage.setItem(SPOTIFY_CLIENT_ID_KEY, tokens.clientId);
          setSpotifyError(null);
        }
      } catch (err) {
        setSpotifyError(err instanceof Error ? err.message : 'Spotify login failed.');
        setModalTab('spotify');
        setModalOpen(true);
      }
    })();
  }, []);

  // Poll Last.fm for Spotify Free live scrobble / now-playing updates
  useEffect(() => {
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
  }, [lastFmEnabled, lastFmCreds, applyTrackUpdate]);

  // Poll Spotify Direct Web API when PKCE tokens exist
  useEffect(() => {
    if (!spotifyTokens) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetchSpotifyCurrentlyPlaying(spotifyTokens);
        if (cancelled) return;
        if (res.bundle.accessToken !== spotifyTokens.accessToken) {
          setSpotifyTokens(res.bundle);
        }
        setSpotifyError(null);
        if (res.track) {
          await applyTrackUpdate(res.track);
        }
      } catch (err) {
        if (!cancelled) {
          setSpotifyError(err instanceof Error ? err.message : 'Spotify sync error.');
        }
      }
    };

    void poll();
    const id = window.setInterval(() => void poll(), 4500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [spotifyTokens, applyTrackUpdate]);

  // Keep fullscreen state synchronized
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Re-acquire Wake Lock if tab returns to foreground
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

  const handleStartMic = useCallback(async () => {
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

  const handleStartTabAudio = useCallback(async () => {
    setAudioError(null);
    const status = await audioEngine.startTabAudio();
    setAudioSource(status.source);
    if (status.error) {
      setAudioError(status.error);
    }
  }, [audioEngine]);

  const handleStartDemo = useCallback(() => {
    setAudioError(null);
    const status = audioEngine.startDemoGroove(118);
    setAudioSource(status.source);
    if (!track) {
      void applyTrackUpdate({
        title: 'Midnight Synthwave Demo',
        artist: '118 BPM Beat Generator',
        source: 'manual',
        isPlaying: true,
        updatedAt: Date.now(),
      });
    }
  }, [audioEngine, track, applyTrackUpdate]);

  const handleToggleDemo = useCallback(() => {
    if (audioSource === 'demo') {
      audioEngine.stop();
      setAudioSource('none');
    } else {
      handleStartDemo();
    }
  }, [audioEngine, audioSource, handleStartDemo]);

  const handleStopAudio = useCallback(() => {
    audioEngine.stop();
    setAudioSource('none');
    setAudioError(null);
  }, [audioEngine]);

  const handleAudioFileSelected = useCallback(
    async (file: File) => {
      setAudioError(null);
      const status = await audioEngine.startAudioFile(file);
      setAudioSource(status.source);
      if (status.error) {
        setAudioError(status.error);
        return;
      }
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      await applyTrackUpdate({
        title: cleanName,
        artist: 'Local Audio File',
        source: 'manual',
        isPlaying: true,
        updatedAt: Date.now(),
      });
    },
    [audioEngine, applyTrackUpdate],
  );

  const handleToggleWakeLock = useCallback(async () => {
    if (wakeLockActive) {
      await wakeLockRef.current?.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }
    if (!('wakeLock' in navigator)) {
      setAudioError('Screen Wake Lock is not supported in this browser.');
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

  const handleConnectSpotifyPkce = useCallback(async (clientId: string) => {
    setSpotifyError(null);
    setSpotifyClientId(clientId);
    localStorage.setItem(SPOTIFY_CLIENT_ID_KEY, clientId.trim());
    await startSpotifyPkceLogin(clientId);
  }, []);

  const handleDisconnectSpotify = useCallback(() => {
    clearStoredSpotifyTokens();
    setSpotifyTokens(null);
    setSpotifyError(null);
  }, []);

  const updateConfig = useCallback((patch: Partial<LightConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  // Keyboard shortcuts on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'h' || e.key === 'H') {
        setHudVisible((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        void handleToggleFullscreen();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMic();
      } else if (e.key >= '1' && e.key <= '5') {
        const modeMap: LightMode[] = ['aurora', 'zones', 'halo', 'pulse', 'lava'];
        updateConfig({ mode: modeMap[parseInt(e.key, 10) - 1] });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFullscreen, handleToggleMic, updateConfig]);

  return (
    <main className="relative h-full w-full overflow-hidden select-none">
      <LightCanvas
        audioEngine={audioEngine}
        palette={palette}
        config={config}
        onMetricsSample={setMetrics}
        onCanvasTap={() => setHudVisible((v) => !v)}
      />

      <NowPlayingCard
        track={track}
        palette={palette}
        audioSource={audioSource}
        metrics={metrics}
        visible={hudVisible && config.showArtworkCard}
        onOpenConnect={() => {
          setModalTab('lastfm');
          setModalOpen(true);
        }}
      />

      <ControlDock
        visible={hudVisible}
        audioSource={audioSource}
        config={config}
        isFullscreen={isFullscreen}
        wakeLockActive={wakeLockActive}
        onToggleMic={handleToggleMic}
        onToggleDemo={handleToggleDemo}
        onModeChange={(mode) => updateConfig({ mode })}
        onIntensityChange={(intensity) => updateConfig({ intensity })}
        onTapTempo={() => {
          const bpm = audioEngine.registerTapTempo();
          if (bpm > 0) {
            setMetrics((prev) => ({ ...prev, bpm }));
          }
        }}
        onToggleWakeLock={() => void handleToggleWakeLock()}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onHideHud={() => setHudVisible(false)}
        onOpenModal={() => {
          setModalTab('audio');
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
          onStartMic={() => void handleStartMic()}
          onStartTabAudio={() => void handleStartTabAudio()}
          onStartDemo={handleStartDemo}
          onStopAudio={handleStopAudio}
          onAudioFileSelected={(file) => void handleAudioFileSelected(file)}
          lastFmCreds={lastFmCreds}
          lastFmConnected={lastFmEnabled}
          lastFmError={lastFmError}
          onConnectLastFm={handleConnectLastFm}
          onDisconnectLastFm={handleDisconnectLastFm}
          onLoadSpotifyLink={handleLoadSpotifyLink}
          onSelectSearchResult={handleSelectSearchResult}
          spotifyClientId={spotifyClientId}
          spotifyConnected={Boolean(spotifyTokens)}
          spotifyError={spotifyError}
          onConnectSpotifyPkce={handleConnectSpotifyPkce}
          onDisconnectSpotify={handleDisconnectSpotify}
          activePalette={palette}
          onSelectPalette={(nextPalette) => setPalette(nextPalette)}
        />
      )}
    </main>
  );
}

export default App;
