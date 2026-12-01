import type { AudioMetrics } from '../types/music';

export interface BeatDetectorOptions {
  sampleRate?: number;
  fftSize?: number;
  cooldownMs?: number;
  historySize?: number;
}

export class BeatDetector {
  private sampleRate: number;
  private fftSize: number;
  private cooldownMs: number;
  private historySize: number;

  private prevBins: Float32Array;
  private fluxHistory: number[] = [];
  private snareFluxHistory: number[] = [];
  private lowHistory: number[] = [];
  private upperHistory: number[] = [];
  private beatTimestamps: number[] = [];
  private snareTimestamps: number[] = [];
  private lastBeatMs = -Infinity;
  private lastSnareMs = -Infinity;
  private lastDropMs = -Infinity;

  private rollingPeak = 0.34;
  private smoothSubBass = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private beatEnvelope = 0;
  private snareEnvelope = 0;
  private buildupEnvelope = 0;
  private peakRecentBuildup = 0;
  private dropEnvelope = 0;
  private currentBpm = 0;
  private spectrumBands = new Float32Array(64);

  constructor(options: BeatDetectorOptions = {}) {
    this.sampleRate = options.sampleRate ?? 48000;
    this.fftSize = options.fftSize ?? 2048;
    this.cooldownMs = options.cooldownMs ?? 210;
    this.historySize = options.historySize ?? 42;
    this.prevBins = new Float32Array(this.fftSize / 2);
  }

  public configure(sampleRate: number, fftSize: number): void {
    if (this.sampleRate === sampleRate && this.fftSize === fftSize) return;
    this.sampleRate = sampleRate;
    this.fftSize = fftSize;
    this.prevBins = new Float32Array(fftSize / 2);
    this.reset();
  }

  public reset(): void {
    this.prevBins.fill(0);
    this.fluxHistory = [];
    this.snareFluxHistory = [];
    this.lowHistory = [];
    this.upperHistory = [];
    this.beatTimestamps = [];
    this.snareTimestamps = [];
    this.lastBeatMs = -Infinity;
    this.lastSnareMs = -Infinity;
    this.lastDropMs = -Infinity;
    this.rollingPeak = 0.34;
    this.smoothSubBass = 0;
    this.smoothBass = 0;
    this.smoothMid = 0;
    this.smoothHigh = 0;
    this.beatEnvelope = 0;
    this.snareEnvelope = 0;
    this.buildupEnvelope = 0;
    this.peakRecentBuildup = 0;
    this.dropEnvelope = 0;
    this.currentBpm = 0;
    this.spectrumBands.fill(0);
  }

  private hzToBin(hz: number): number {
    const nyquist = this.sampleRate / 2;
    const binCount = this.fftSize / 2;
    const clampedHz = Math.max(0, Math.min(nyquist, hz));
    return Math.min(binCount - 1, Math.max(0, Math.round((clampedHz / nyquist) * (binCount - 1))));
  }

  private bandAverage(bins: Uint8Array, lowHz: number, highHz: number): number {
    const start = this.hzToBin(lowHz);
    const end = Math.max(start, this.hzToBin(highHz));
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i += 1) {
      sum += bins[i] / 255;
      count += 1;
    }
    return count > 0 ? sum / count : 0;
  }

  private computeStats(values: number[]): { mean: number; stdDev: number } {
    if (values.length === 0) return { mean: 0, stdDev: 0 };
    let mean = 0;
    for (let i = 0; i < values.length; i += 1) {
      mean += values[i];
    }
    mean /= values.length;

    let variance = 0;
    for (let i = 0; i < values.length; i += 1) {
      const delta = values[i] - mean;
      variance += delta * delta;
    }
    return { mean, stdDev: Math.sqrt(variance / values.length) };
  }

  public process(
    bins: Uint8Array,
    nowMs: number,
    options: { sensitivity: number; autoGain: boolean; gentleMode?: boolean; noiseGate?: number },
  ): AudioMetrics {
    const { sensitivity, autoGain, gentleMode = false, noiseGate = 0.08 } = options;

    const rawSub = this.bandAverage(bins, 24, 90);
    const rawBass = this.bandAverage(bins, 90, 250);
    const rawMid = this.bandAverage(bins, 250, 2000);
    const rawHigh = this.bandAverage(bins, 2000, 12000);
    const rawPeak = Math.max(rawSub, rawBass, rawMid * 0.9, rawHigh * 0.8);
    const isSignalPresent = rawPeak > noiseGate;

    if (autoGain) {
      if (rawPeak > this.rollingPeak) {
        this.rollingPeak = this.rollingPeak * 0.65 + rawPeak * 0.35;
      } else if (isSignalPresent) {
        this.rollingPeak = Math.max(0.26, this.rollingPeak * 0.994);
      } else {
        this.rollingPeak = this.rollingPeak * 0.99 + 0.34 * 0.01;
      }
    } else {
      this.rollingPeak = 0.72;
    }

    const gain = (1 / Math.max(0.26, this.rollingPeak)) * sensitivity;

    const scaleEnergy = (val: number) => {
      if (!isSignalPresent) return 0;
      const gated = Math.max(0, val - noiseGate);
      return Math.min(1, Math.pow(gated * gain, 0.92));
    };

    const targetSub = scaleEnergy(rawSub);
    const targetBass = scaleEnergy(rawBass);
    const targetMid = scaleEnergy(rawMid);
    const targetHigh = scaleEnergy(rawHigh);

    const attack = gentleMode ? 0.38 : 0.62;
    const release = gentleMode ? 0.14 : 0.22;

    const smooth = (curr: number, next: number) => {
      const val = next > curr ? curr + (next - curr) * attack : curr + (next - curr) * release;
      return val < 0.004 ? 0 : val;
    };

    this.smoothSubBass = smooth(this.smoothSubBass, targetSub);
    this.smoothBass = smooth(this.smoothBass, targetBass);
    this.smoothMid = smooth(this.smoothMid, targetMid);
    this.smoothHigh = smooth(this.smoothHigh, targetHigh);

    // Low-end spectral flux (28-300 Hz) for kick/bass beat detection
    const lowStart = this.hzToBin(28);
    const lowEnd = Math.max(lowStart + 1, this.hzToBin(300));
    let lowFlux = 0;
    for (let i = lowStart; i <= lowEnd; i += 1) {
      const val = bins[i] / 255;
      const diff = val - this.prevBins[i];
      if (diff > 0) lowFlux += diff;
      this.prevBins[i] = val;
    }
    lowFlux /= lowEnd - lowStart + 1;

    // Upper-mid spectral flux (450-3800 Hz) for snare/clap transients
    const snareStart = this.hzToBin(450);
    const snareEnd = Math.max(snareStart + 1, this.hzToBin(3800));
    let snareFlux = 0;
    for (let i = lowEnd + 1; i < Math.min(bins.length, this.prevBins.length); i += 1) {
      const val = bins[i] / 255;
      if (i >= snareStart && i <= snareEnd) {
        const diff = val - this.prevBins[i];
        if (diff > 0) snareFlux += diff;
      }
      this.prevBins[i] = val;
    }
    snareFlux /= snareEnd - snareStart + 1;

    this.fluxHistory.push(lowFlux);
    if (this.fluxHistory.length > this.historySize) this.fluxHistory.shift();

    this.snareFluxHistory.push(snareFlux);
    if (this.snareFluxHistory.length > this.historySize) this.snareFluxHistory.shift();

    const lowRaw = (rawSub + rawBass) * 0.5;
    const upperRaw = (rawMid + rawHigh) * 0.5;
    this.lowHistory.push(lowRaw);
    if (this.lowHistory.length > 96) this.lowHistory.shift();
    this.upperHistory.push(upperRaw);
    if (this.upperHistory.length > 96) this.upperHistory.shift();

    const lowStats = this.computeStats(this.fluxHistory);
    const sensitivityOffset = Math.max(0.95, 2.05 - (sensitivity - 1) * 0.45);
    const threshold = lowStats.mean + lowStats.stdDev * sensitivityOffset;
    const minFluxFloor = 0.042 / Math.max(0.5, sensitivity);
    const minLowEnergyFloor = Math.max(noiseGate + 0.06, 0.14);

    const isBeatFrame =
      isSignalPresent &&
      Math.max(rawSub, rawBass) > minLowEnergyFloor &&
      this.fluxHistory.length >= 6 &&
      lowFlux > threshold &&
      lowFlux > minFluxFloor &&
      nowMs - this.lastBeatMs >= this.cooldownMs;

    if (isBeatFrame) {
      this.lastBeatMs = nowMs;
      this.beatEnvelope = 1;
      this.recordBeat(nowMs);
    } else {
      const decay = gentleMode ? 0.91 : 0.85;
      this.beatEnvelope = Math.max(0, this.beatEnvelope * decay);
      if (this.beatEnvelope < 0.01) this.beatEnvelope = 0;
      if (this.lastBeatMs > -Infinity && nowMs - this.lastBeatMs > 3500) {
        this.currentBpm = 0;
      }
    }

    // Snare / clap detection
    const snareStats = this.computeStats(this.snareFluxHistory);
    const snareThreshold = snareStats.mean + snareStats.stdDev * Math.max(0.9, sensitivityOffset * 0.95);
    const minSnareFlux = 0.032 / Math.max(0.5, sensitivity);
    const isSnareFrame =
      isSignalPresent &&
      rawMid > Math.max(noiseGate + 0.04, 0.11) &&
      this.snareFluxHistory.length >= 6 &&
      snareFlux > snareThreshold &&
      snareFlux > minSnareFlux &&
      nowMs - this.lastSnareMs >= 180;

    if (isSnareFrame) {
      this.lastSnareMs = nowMs;
      this.snareEnvelope = 1;
      this.snareTimestamps.push(nowMs);
      if (this.snareTimestamps.length > 16) this.snareTimestamps.shift();
    } else {
      this.snareEnvelope = Math.max(0, this.snareEnvelope * (gentleMode ? 0.9 : 0.84));
      if (this.snareEnvelope < 0.01) this.snareEnvelope = 0;
    }

    // Buildup & drop intelligence
    const { mean: lowMean } = this.computeStats(this.lowHistory);
    const { mean: upperMean } = this.computeStats(this.upperHistory);
    const recentSnareCount = this.snareTimestamps.filter((t) => nowMs - t < 1300).length;

    const isTensionFrame =
      isSignalPresent &&
      this.lowHistory.length >= 16 &&
      ((upperRaw > Math.max(0.14, upperMean * 1.15) && lowRaw < Math.max(0.16, lowMean * 0.88)) ||
        (recentSnareCount >= 4 && upperRaw > lowRaw * 1.15));

    if (isTensionFrame) {
      this.buildupEnvelope = Math.min(1, this.buildupEnvelope + 0.045);
      this.peakRecentBuildup = Math.max(this.peakRecentBuildup, this.buildupEnvelope);
    } else {
      this.buildupEnvelope = Math.max(0, this.buildupEnvelope * 0.94);
      if (this.buildupEnvelope < 0.01) this.buildupEnvelope = 0;
      this.peakRecentBuildup = Math.max(0, this.peakRecentBuildup * 0.975);
      if (this.peakRecentBuildup < 0.02) this.peakRecentBuildup = 0;
    }

    const dropReady = nowMs - this.lastDropMs >= 4500;
    const isDropFrame =
      isBeatFrame &&
      dropReady &&
      ((this.peakRecentBuildup >= 0.3 && Math.max(rawSub, rawBass) > 0.28) ||
        (this.lowHistory.length >= 24 && lowMean < 0.22 && lowRaw > Math.max(0.42, lowMean * 1.8)));

    if (isDropFrame) {
      this.lastDropMs = nowMs;
      this.dropEnvelope = 1;
      this.buildupEnvelope = 0;
      this.peakRecentBuildup = 0;
    } else {
      this.dropEnvelope = Math.max(0, this.dropEnvelope * (gentleMode ? 0.94 : 0.962));
      if (this.dropEnvelope < 0.01) this.dropEnvelope = 0;
    }

    this.updateLogSpectrum(bins, gain, noiseGate, isSignalPresent);

    const energy = Math.min(
      1,
      this.smoothSubBass * 0.35 + this.smoothBass * 0.35 + this.smoothMid * 0.2 + this.smoothHigh * 0.1,
    );

    return {
      subBass: this.smoothSubBass,
      bass: this.smoothBass,
      mid: this.smoothMid,
      high: this.smoothHigh,
      energy,
      beat: this.beatEnvelope,
      snare: this.snareEnvelope,
      buildup: this.buildupEnvelope,
      drop: this.dropEnvelope,
      isBeatFrame,
      isSnareFrame,
      isDropFrame,
      bpm: this.currentBpm,
      spectrum: this.spectrumBands,
      peakLevel: Math.min(1, rawPeak),
    };
  }

  private recordBeat(nowMs: number): void {
    this.beatTimestamps.push(nowMs);
    if (this.beatTimestamps.length > 12) {
      this.beatTimestamps.shift();
    }

    if (this.beatTimestamps.length < 4) return;

    const intervals: number[] = [];
    for (let i = 1; i < this.beatTimestamps.length; i += 1) {
      const diff = this.beatTimestamps[i] - this.beatTimestamps[i - 1];
      if (diff >= 260 && diff <= 1500) {
        intervals.push(diff);
      }
    }

    if (intervals.length < 3) return;
    intervals.sort((a, b) => a - b);
    const medianMs = intervals[Math.floor(intervals.length / 2)];
    let bpm = 60000 / medianMs;
    while (bpm < 72) bpm *= 2;
    while (bpm > 176) bpm /= 2;

    const rounded = Math.round(bpm);
    this.currentBpm = this.currentBpm === 0 ? rounded : Math.round(this.currentBpm * 0.6 + rounded * 0.4);
  }

  private updateLogSpectrum(
    bins: Uint8Array,
    gain: number,
    noiseGate: number,
    isSignalPresent: boolean,
  ): void {
    const bandCount = this.spectrumBands.length;
    const minHz = 32;
    const maxHz = Math.min(12000, this.sampleRate / 2);
    const ratio = maxHz / minHz;

    for (let b = 0; b < bandCount; b += 1) {
      const lowHz = minHz * Math.pow(ratio, b / bandCount);
      const highHz = minHz * Math.pow(ratio, (b + 1) / bandCount);
      const raw = isSignalPresent ? this.bandAverage(bins, lowHz, highHz) : 0;
      const val = Math.min(1, Math.max(0, raw - noiseGate) * gain);
      const prev = this.spectrumBands[b];
      const next = val > prev ? prev + (val - prev) * 0.65 : prev + (val - prev) * 0.25;
      this.spectrumBands[b] = next < 0.004 ? 0 : next;
    }
  }
}

export function createSilentMetrics(): AudioMetrics {
  return {
    subBass: 0,
    bass: 0,
    mid: 0,
    high: 0,
    energy: 0,
    beat: 0,
    snare: 0,
    buildup: 0,
    drop: 0,
    isBeatFrame: false,
    isSnareFrame: false,
    isDropFrame: false,
    bpm: 0,
    spectrum: new Float32Array(64),
    peakLevel: 0,
  };
}
