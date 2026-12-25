import { afterEach, describe, expect, it, vi } from 'vitest';
import { MUSIC_TRACKS, MusicEngine } from './music.js';

function createMockParam() {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function createMockAudioContext() {
  const makeNode = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    gain: createMockParam(),
    frequency: createMockParam(),
    detune: createMockParam(),
    Q: createMockParam(),
    type: 'sine',
    start: vi.fn(),
    stop: vi.fn(),
  });
  return {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(makeNode),
    createOscillator: vi.fn(makeNode),
    createBiquadFilter: vi.fn(makeNode),
    createBuffer: vi.fn((_channels, length) => ({
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => ({ ...makeNode(), playbackRate: { value: 1 }, buffer: null })),
  };
}

describe('MUSIC_TRACKS & MusicEngine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('places Carol of the Bells (carol) as the first default track', () => {
    expect(MUSIC_TRACKS[0].id).toBe('carol');
    expect(MUSIC_TRACKS.map((t) => t.id)).toEqual([
      'carol',
      'lounge',
      'piano',
      'jazz',
      'ballad',
    ]);

    const engine = new MusicEngine();
    expect(engine.trackId).toBe('carol');
  });

  it('cycles through all tracks and wraps back to carol', () => {
    const engine = new MusicEngine();
    const order = [];
    for (let i = 0; i < MUSIC_TRACKS.length; i += 1) {
      order.push(engine.next());
    }
    expect(order).toEqual(['lounge', 'piano', 'jazz', 'ballad', 'carol']);
  });

  it('schedules the full 32-bar 3/4 pattern for carol with melody and chimes', () => {
    vi.useFakeTimers();
    const ctx = createMockAudioContext();
    const engine = new MusicEngine();
    engine.attach(ctx);

    expect(engine.start('carol')).toBe(true);
    expect(engine._stepsPerBar).toBe(6);
    expect(engine._loopSteps).toBe(192);

    const bellSpy = vi.spyOn(engine, '_bell');
    const stepDur = engine._stepDur();

    for (let step = 0; step < engine._loopSteps; step += 1) {
      engine._scheduleStep(step, step * stepDur);
    }

    const calls = bellSpy.mock.calls.map(([, t, midi, dur, gain]) => ({
      t,
      midi,
      dur,
      gain,
    }));

    // Opening bar ostinato: G4 (67), F#4 (66), G4 (67), E4 (64) at steps 0, 2, 3, 4
    expect(calls.slice(0, 4)).toEqual([
      { t: 0, midi: 67, dur: stepDur * 2 * 1.25, gain: 0.048 },
      { t: stepDur * 2, midi: 66, dur: stepDur * 1 * 1.25, gain: 0.048 },
      { t: stepDur * 3, midi: 67, dur: stepDur * 1 * 1.25, gain: 0.048 },
      { t: stepDur * 4, midi: 64, dur: stepDur * 2 * 1.25, gain: 0.048 },
    ]);

    // Bar 5 (step 24) includes both the ostinato melody and sustained E5 (76) chime
    const bar5Calls = calls.filter((c) => Math.abs(c.t - 24 * stepDur) < 1e-6);
    expect(bar5Calls).toEqual([
      { t: 24 * stepDur, midi: 67, dur: stepDur * 2 * 1.25, gain: 0.048 },
      { t: 24 * stepDur, midi: 76, dur: stepDur * 6 * 1.15, gain: 0.034 },
    ]);

    // Bar 29 (step 168) triggers the "ding, dong" chime (E5 -> B4)
    const bar29Chimes = calls.filter((c) => c.gain === 0.034 && c.t >= 168 * stepDur && c.t < 174 * stepDur);
    expect(bar29Chimes).toEqual([
      { t: 168 * stepDur, midi: 76, dur: stepDur * 3 * 1.15, gain: 0.034 },
      { t: 171 * stepDur, midi: 71, dur: stepDur * 3 * 1.15, gain: 0.034 },
    ]);

    expect(bellSpy.mock.calls.length).toBeGreaterThan(130);
    engine.dispose();
    vi.useRealTimers();
  });

  it('clamps and applies music volume changes including 0', () => {
    const ctx = createMockAudioContext();
    const engine = new MusicEngine();
    engine.attach(ctx);

    engine.setVolume(1.5);
    expect(engine.volume).toBe(1);

    engine.setVolume(0);
    expect(engine.volume).toBe(0);
    expect(engine._out.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.1);

    engine.setVolume(-0.4);
    expect(engine.volume).toBe(0);
    engine.dispose();
  });
});
