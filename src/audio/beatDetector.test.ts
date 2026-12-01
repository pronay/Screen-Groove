import { describe, expect, it } from 'vitest';
import { BeatDetector } from './beatDetector';

function makeSilentBins(size = 1024): Uint8Array {
  return new Uint8Array(size);
}

function makeBassKickBins(size = 1024, amplitude = 230): Uint8Array {
  const bins = new Uint8Array(size);
  // Populate bins around 40-180 Hz (bins 2..8 at 48kHz / 2048 FFT)
  for (let i = 1; i <= 9; i += 1) {
    bins[i] = amplitude;
  }
  return bins;
}

describe('BeatDetector', () => {
  it('stays calm on silence and noise below gate', () => {
    const detector = new BeatDetector({ sampleRate: 48000, fftSize: 2048 });
    const silent = makeSilentBins();

    let metrics = detector.process(silent, 0, { sensitivity: 1, autoGain: true });
    for (let f = 1; f < 20; f += 1) {
      metrics = detector.process(silent, f * 16.6, { sensitivity: 1, autoGain: true });
    }

    expect(metrics.isBeatFrame).toBe(false);
    expect(metrics.energy).toBe(0);
  });

  it('does not pulsate or trigger false beats on fluctuating room mic noise', () => {
    const detector = new BeatDetector({ sampleRate: 48000, fftSize: 2048 });
    const noiseBins = new Uint8Array(1024);

    let anyBeat = false;
    let maxEnergy = 0;

    for (let f = 0; f < 120; f += 1) {
      for (let b = 0; b < 40; b += 1) {
        // Simulate ~5-7% fluctuating ambient room hum / fan noise
        noiseBins[b] = 10 + ((f * 7 + b * 3) % 9);
      }
      const metrics = detector.process(noiseBins, f * 16.6, {
        sensitivity: 1.5,
        autoGain: true,
        noiseGate: 0.08,
      });
      if (metrics.isBeatFrame) anyBeat = true;
      if (metrics.energy > maxEnergy) maxEnergy = metrics.energy;
    }

    expect(anyBeat).toBe(false);
    expect(maxEnergy).toBe(0);
  });

  it('detects buildup tension followed by an explosive drop impact', () => {
    const detector = new BeatDetector({ sampleRate: 48000, fftSize: 2048 });
    const steadyBins = new Uint8Array(1024);
    const riserBins = new Uint8Array(1024);
    const dropBins = new Uint8Array(1024);

    // Steady normal track baseline for 1s
    for (let i = 1; i <= 10; i += 1) steadyBins[i] = 120;
    for (let i = 20; i <= 80; i += 1) steadyBins[i] = 65;

    // Buildup: low bass pulls back while high-mid riser/snare surges
    for (let i = 1; i <= 10; i += 1) riserBins[i] = 28;
    for (let i = 20; i <= 120; i += 1) riserBins[i] = 185;

    // Drop: massive sub/bass explosion
    for (let i = 1; i <= 10; i += 1) dropBins[i] = 245;
    for (let i = 20; i <= 80; i += 1) dropBins[i] = 110;

    let t = 0;
    for (let f = 0; f < 60; f += 1) {
      t += 16.6;
      detector.process(steadyBins, t, { sensitivity: 1.2, autoGain: true });
    }

    let peakBuildup = 0;
    for (let f = 0; f < 45; f += 1) {
      t += 16.6;
      const res = detector.process(riserBins, t, { sensitivity: 1.2, autoGain: true });
      if (res.buildup > peakBuildup) peakBuildup = res.buildup;
    }

    let triggeredDrop = false;
    for (let f = 0; f < 6; f += 1) {
      t += 16.6;
      const res = detector.process(dropBins, t, { sensitivity: 1.2, autoGain: true });
      if (res.isDropFrame) triggeredDrop = true;
    }

    expect(peakBuildup).toBeGreaterThan(0.3);
    expect(triggeredDrop).toBe(true);
  });

  it('detects periodic 120 BPM bass kicks and estimates BPM', () => {
    const detector = new BeatDetector({ sampleRate: 48000, fftSize: 2048 });
    const quiet = makeSilentBins();
    const kick = makeBassKickBins();

    // Warm up history window over 4 seconds at 60fps with kicks every 500ms (120 BPM)
    let detectedBeats = 0;
    let lastBpm = 0;

    for (let frame = 0; frame < 240; frame += 1) {
      const nowMs = frame * (1000 / 60);
      const phaseInBeat = nowMs % 500;
      const bins = phaseInBeat < 35 ? kick : quiet;
      const res = detector.process(bins, nowMs, { sensitivity: 1.2, autoGain: true });
      if (res.isBeatFrame) {
        detectedBeats += 1;
      }
      if (res.bpm > 0) {
        lastBpm = res.bpm;
      }
    }

    expect(detectedBeats).toBeGreaterThanOrEqual(5);
    expect(lastBpm).toBeGreaterThanOrEqual(112);
    expect(lastBpm).toBeLessThanOrEqual(128);
  });
});
