import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './audioEngine';

describe('AudioEngine Web Audio routing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('never routes analyser or microphone input into speaker destination after Demo Groove', async () => {
    const analyserConnections = new Set<unknown>();
    const destination = { kind: 'destination' };

    const analyserNode = {
      fftSize: 2048,
      frequencyBinCount: 1024,
      minDecibels: -100,
      maxDecibels: -30,
      smoothingTimeConstant: 0.8,
      connect: vi.fn((target: unknown) => analyserConnections.add(target)),
      disconnect: vi.fn(() => analyserConnections.clear()),
      getByteFrequencyData: vi.fn(),
    };

    const makeConnectable = () => ({
      gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      type: 'lowpass',
      frequency: { value: 1000, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const mockCtx = {
      state: 'running',
      sampleRate: 48000,
      currentTime: 0,
      destination,
      resume: vi.fn(async () => undefined),
      createAnalyser: vi.fn(() => analyserNode),
      createGain: vi.fn(() => makeConnectable()),
      createOscillator: vi.fn(() => makeConnectable()),
      createBiquadFilter: vi.fn(() => makeConnectable()),
      createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(128) })),
      createBufferSource: vi.fn(() => ({ ...makeConnectable(), buffer: null })),
      createMediaStreamSource: vi.fn(() => makeConnectable()),
    };

    const stopTrack = vi.fn();
    vi.stubGlobal('window', {
      AudioContext: vi.fn(() => mockCtx),
      isSecureContext: true,
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
    });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: stopTrack }],
        })),
      },
    });

    const engine = new AudioEngine();
    engine.startDemoGroove(118);
    expect(analyserConnections.has(destination)).toBe(false);

    const micStatus = await engine.startMic();
    expect(micStatus.source).toBe('mic');
    expect(analyserConnections.has(destination)).toBe(false);
    expect(analyserNode.connect).not.toHaveBeenCalledWith(destination);

    engine.stop();
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });
});
