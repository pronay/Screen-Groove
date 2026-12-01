import type { AudioMetrics, AudioSourceType } from '../types/music';
import { BeatDetector, createSilentMetrics } from './beatDetector';

export interface AudioEngineStatus {
  source: AudioSourceType;
  error?: string;
  isActive: boolean;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private detector = new BeatDetector();

  private sourceType: AudioSourceType = 'none';
  private isActive = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    this.sourceType = 'none';
    this.isActive = false;
    this.detector.reset();
  }

  public async startMic(): Promise<AudioEngineStatus> {
    if (!window.isSecureContext) {
      return {
        source: 'none',
        isActive: false,
        error:
          'Microphone access requires HTTPS on mobile browsers. Open Screen Groove over HTTPS (or localhost on PC).',
      };
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        source: 'none',
        isActive: false,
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
      this.isActive = true;
      return { source: 'mic', isActive: true };
    } catch (err) {
      this.stop();
      const message =
        err instanceof Error ? err.message : 'Microphone permission was denied or unavailable.';
      return { source: 'none', isActive: false, error: message };
    }
  }

  public getSource(): AudioSourceType {
    return this.sourceType;
  }

  public sampleMetrics(
    nowMs: number,
    options: { sensitivity: number; autoGain: boolean; gentleMode: boolean; noiseGate?: number },
  ): AudioMetrics {
    if (this.sourceType === 'none' || !this.isActive || !this.analyser || !this.freqBins) {
      return createSilentMetrics();
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    return this.detector.process(this.freqBins, nowMs, options);
  }
}
