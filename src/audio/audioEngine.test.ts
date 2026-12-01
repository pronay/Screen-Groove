import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './audioEngine';

describe('AudioEngine microphone routing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('connects microphone to analyser only and never routes audio to speakers', async () => {
    const destination = { kind: 'destination' };
    const analyserConnect = vi.fn();
    const analyserDisconnect = vi.fn();
    const micSourceConnect = vi.fn();
    const micSourceDisconnect = vi.fn();

    const analyserNode = {
      fftSize: 2048,
      frequencyBinCount: 1024,
      minDecibels: -100,
      maxDecibels: -30,
      smoothingTimeConstant: 0.8,
      connect: analyserConnect,
      disconnect: analyserDisconnect,
      getByteFrequencyData: vi.fn(),
    };

    const mockCtx = {
      state: 'running',
      sampleRate: 48000,
      destination,
      resume: vi.fn(async () => undefined),
      createAnalyser: vi.fn(() => analyserNode),
      createMediaStreamSource: vi.fn(() => ({
        connect: micSourceConnect,
        disconnect: micSourceDisconnect,
      })),
    };

    const stopTrack = vi.fn();
    vi.stubGlobal('window', {
      AudioContext: vi.fn(() => mockCtx),
      isSecureContext: true,
    });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: stopTrack }],
        })),
      },
    });

    const engine = new AudioEngine();
    expect(engine.sampleMetrics(0, { sensitivity: 1, autoGain: true, gentleMode: false }).bpm).toBe(0);

    const status = await engine.startMic();
    expect(status.source).toBe('mic');
    expect(status.isActive).toBe(true);
    expect(micSourceConnect).toHaveBeenCalledWith(analyserNode);
    expect(analyserConnect).not.toHaveBeenCalled();

    engine.stop();
    expect(micSourceDisconnect).toHaveBeenCalledTimes(1);
    expect(analyserDisconnect).toHaveBeenCalledTimes(1);
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });
});
