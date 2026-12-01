import type { AudioMetrics, AudioSourceType } from '../types/music';
import { BeatDetector, createIdleMetrics } from './beatDetector';

export interface AudioEngineStatus {
  source: AudioSourceType;
  error?: string;
  fileName?: string;
  isPlaying: boolean;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: AudioNode | null = null;
  private fileAudioEl: HTMLAudioElement | null = null;
  private fileObjectUrl: string | null = null;
  private demoTimer: number | null = null;
  private detector = new BeatDetector();

  private sourceType: AudioSourceType = 'none';
  private isPlaying = false;
  private manualTapBpm = 0;
  private tapTimestamps: number[] = [];

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.minDecibels = -76;
      this.analyser.maxDecibels = -16;
      this.analyser.smoothingTimeConstant = 0.68;
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    this.detector.configure(this.ctx.sampleRate, this.analyser.fftSize);
    return this.ctx;
  }

  public stop(): void {
    if (this.demoTimer !== null) {
      window.clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
      this.sourceNode = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // Ignore already-disconnected analyser
      }
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.fileAudioEl) {
      this.fileAudioEl.pause();
      this.fileAudioEl.src = '';
      this.fileAudioEl = null;
    }
    if (this.fileObjectUrl) {
      URL.revokeObjectURL(this.fileObjectUrl);
      this.fileObjectUrl = null;
    }
    this.sourceType = 'none';
    this.isPlaying = false;
    this.detector.reset();
  }

  public async startMic(): Promise<AudioEngineStatus> {
    if (!window.isSecureContext) {
      return {
        source: 'none',
        isPlaying: false,
        error:
          'Microphone capture requires HTTPS on mobile/LAN browsers. Open this app via HTTPS (or localhost on PC), or use Demo Groove / Audio File.',
      };
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        source: 'none',
        isPlaying: false,
        error: 'Microphone API is unavailable in this browser.',
      };
    }

    this.stop();

    try {
      const ctx = this.ensureContext();
      // Disable voice-call DSP so bass and drum transients stay natural and punchy.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      this.stream = stream;
      const micSource = ctx.createMediaStreamSource(stream);
      micSource.connect(this.analyser!);
      this.sourceNode = micSource;
      this.sourceType = 'mic';
      this.isPlaying = true;
      return { source: 'mic', isPlaying: true };
    } catch (err) {
      this.stop();
      const message =
        err instanceof Error ? err.message : 'Microphone permission was denied or unavailable.';
      return { source: 'none', isPlaying: false, error: message };
    }
  }

  public async startTabAudio(): Promise<AudioEngineStatus> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return {
        source: 'none',
        isPlaying: false,
        error: 'Tab/System audio capture is supported on desktop Chrome/Edge browsers.',
      };
    }

    this.stop();

    try {
      const ctx = this.ensureContext();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        } as MediaTrackConstraints,
      });

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        for (const t of stream.getTracks()) t.stop();
        return {
          source: 'none',
          isPlaying: false,
          error: 'No audio track shared. Make sure to check "Share tab audio" or "Share system audio".',
        };
      }

      // Stop video immediately; only audio is needed for lighting analysis.
      for (const vTrack of stream.getVideoTracks()) {
        vTrack.stop();
      }

      audioTracks[0].addEventListener('ended', () => {
        this.stop();
      });

      this.stream = stream;
      const tabSource = ctx.createMediaStreamSource(stream);
      tabSource.connect(this.analyser!);
      this.sourceNode = tabSource;
      this.sourceType = 'tab';
      this.isPlaying = true;
      return { source: 'tab', isPlaying: true };
    } catch (err) {
      this.stop();
      const message = err instanceof Error ? err.message : 'Tab audio sharing was canceled.';
      return { source: 'none', isPlaying: false, error: message };
    }
  }

  public async startAudioFile(file: File): Promise<AudioEngineStatus> {
    this.stop();

    try {
      const ctx = this.ensureContext();
      const url = URL.createObjectURL(file);
      this.fileObjectUrl = url;

      const audio = new Audio();
      audio.src = url;
      audio.loop = true;
      audio.crossOrigin = 'anonymous';
      this.fileAudioEl = audio;

      const mediaSource = ctx.createMediaElementSource(audio);
      mediaSource.connect(this.analyser!);
      mediaSource.connect(ctx.destination);
      this.sourceNode = mediaSource;

      await audio.play();
      this.sourceType = 'file';
      this.isPlaying = true;
      return { source: 'file', fileName: file.name, isPlaying: true };
    } catch (err) {
      this.stop();
      const message = err instanceof Error ? err.message : 'Unable to play the selected audio file.';
      return { source: 'none', isPlaying: false, error: message };
    }
  }

  public startDemoGroove(bpm = 118): AudioEngineStatus {
    this.stop();

    const ctx = this.ensureContext();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.42;
    masterGain.connect(this.analyser!);
    masterGain.connect(ctx.destination);
    this.sourceNode = masterGain;

    this.sourceType = 'demo';
    this.isPlaying = true;

    const stepMs = (60 / bpm / 4) * 1000;
    let step = 0;

    // Minor pentatonic / synthwave chord root progression
    const bassNotes = [55, 55, 65.41, 73.42]; // A1, A1, C2, D2
    const padChords = [
      [220, 261.63, 329.63],
      [196, 246.94, 293.66],
      [174.61, 220, 261.63],
      [164.81, 196, 246.94],
    ];

    const triggerKick = (time: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
      gain.gain.setValueAtTime(0.95, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(time);
      osc.stop(time + 0.36);
    };

    const triggerBass = (time: number, freq: number) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, time);
      filter.frequency.exponentialRampToValueAtTime(140, time + 0.18);
      gain.gain.setValueAtTime(0.4, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      osc.start(time);
      osc.stop(time + 0.24);
    };

    const triggerHat = (time: number, accent: boolean) => {
      const bufferSize = Math.floor(ctx.sampleRate * 0.05);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6500;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(accent ? 0.24 : 0.1, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      noise.start(time);
    };

    const triggerPad = (time: number, freqs: number[]) => {
      for (const freq of freqs) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        filter.type = 'lowpass';
        filter.frequency.value = 1350;
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(0.11, time + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 1.85);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        osc.start(time);
        osc.stop(time + 1.9);
      }
    };

    const tick = () => {
      if (!this.ctx || this.sourceType !== 'demo') return;
      const t = this.ctx.currentTime + 0.02;
      const barStep = step % 16;
      const barIndex = Math.floor(step / 16) % 4;

      if (barStep % 4 === 0) {
        triggerKick(t);
      }
      if (barStep % 4 === 2) {
        triggerBass(t, bassNotes[barIndex]);
      }
      if (barStep % 2 === 1) {
        triggerHat(t, barStep % 4 === 3);
      }
      if (barStep === 0) {
        triggerPad(t, padChords[barIndex]);
      }
      step += 1;
    };

    tick();
    this.demoTimer = window.setInterval(tick, stepMs);
    return { source: 'demo', isPlaying: true };
  }

  public registerTapTempo(nowMs = performance.now()): number {
    if (this.tapTimestamps.length > 0 && nowMs - this.tapTimestamps[this.tapTimestamps.length - 1] > 2200) {
      this.tapTimestamps = [];
    }
    this.tapTimestamps.push(nowMs);
    if (this.tapTimestamps.length > 6) {
      this.tapTimestamps.shift();
    }
    if (this.tapTimestamps.length < 2) return this.manualTapBpm;

    let sum = 0;
    for (let i = 1; i < this.tapTimestamps.length; i += 1) {
      sum += this.tapTimestamps[i] - this.tapTimestamps[i - 1];
    }
    const avgMs = sum / (this.tapTimestamps.length - 1);
    const bpm = Math.round(Math.max(55, Math.min(190, 60000 / avgMs)));
    this.manualTapBpm = bpm;
    return bpm;
  }

  public getSource(): AudioSourceType {
    return this.sourceType;
  }

  public getManualBpm(): number {
    return this.manualTapBpm;
  }

  public sampleMetrics(
    nowMs: number,
    options: { sensitivity: number; autoGain: boolean; gentleMode: boolean; noiseGate?: number },
  ): AudioMetrics {
    if (this.sourceType === 'none' || !this.isPlaying || !this.analyser || !this.freqBins) {
      return createIdleMetrics(nowMs, this.manualTapBpm || 104);
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    const metrics = this.detector.process(this.freqBins, nowMs, options);
    if (metrics.bpm === 0 && this.manualTapBpm > 0) {
      metrics.bpm = this.manualTapBpm;
    }
    return metrics;
  }
}
