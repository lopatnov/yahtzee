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

  it('schedules the full 32-bar 3/4 pattern for carol without errors', () => {
    vi.useFakeTimers();
    const ctx = createMockAudioContext();
    const engine = new MusicEngine();
    engine.attach(ctx);

    expect(engine.start('carol')).toBe(true);
    expect(engine._stepsPerBar).toBe(6);
    expect(engine._loopSteps).toBe(192);

    for (let step = 0; step < engine._loopSteps; step += 1) {
      engine._scheduleStep(step, step * 0.2);
    }

    expect(ctx.createOscillator).toHaveBeenCalled();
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
