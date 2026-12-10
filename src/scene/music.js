/**
 * Procedural pub music — 100% synthesised, no audio files.
 *
 * Four short loops (8–16 bars) in a warm late-night lounge mood. A look-ahead
 * scheduler queues notes on the AudioContext clock, so timing does not depend
 * on the render loop. Everything is deliberately quiet: the music sits far
 * below the dice and UI sounds.
 *
 * The engine never throws; if the context is missing or suspended it silently
 * does nothing and retries on the next start().
 */

const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Tracks offered in the HUD. Ids must stay stable — the UI stores them. */
export const MUSIC_TRACKS = [
  { id: 'lounge', name: 'Лаунж у стойки' },
  { id: 'piano', name: 'Тихий рояль' },
  { id: 'jazz', name: 'Джем в баре' },
  { id: 'ballad', name: 'Ночная баллада' },
];

/**
 * One entry per track: a chord per bar, a bass line, a lead style and a drum
 * flag. All harmonies are soft jazz voicings (maj7 / m9 / 13) so a loop can
 * spin for a long time without grating.
 */
const ARRANGEMENTS = {
  lounge: {
    bpm: 74,
    swing: 0.14,
    density: 0.42,
    lead: 'arp',
    drums: false,
    brightness: 0.35,
    chords: [
      [50, 57, 60, 64, 65], // Dm9
      [43, 53, 59, 64, 65], // G13
      [48, 55, 59, 62, 64], // Cmaj9
      [45, 52, 59, 60, 64], // Am9
    ],
    bass: [38, 43, 36, 45],
  },
  piano: {
    bpm: 62,
    swing: 0.02,
    density: 0.55,
    lead: 'broken',
    drums: false,
    brightness: 0.5,
    chords: [
      [48, 55, 59, 64], // Cmaj7
      [45, 52, 55, 60], // Am7
      [41, 48, 52, 57], // Fmaj7
      [43, 50, 53, 59], // G7
    ],
    bass: [36, 33, 29, 31],
  },
  jazz: {
    bpm: 104,
    swing: 0.26,
    density: 0.5,
    lead: 'melody',
    drums: true,
    brightness: 0.62,
    chords: [
      [50, 57, 60, 65], // Dm7
      [43, 53, 59, 65], // G7
      [48, 55, 59, 64], // Cmaj7
      [45, 52, 55, 61], // A7
    ],
    bass: [38, 43, 36, 45],
  },
  ballad: {
    bpm: 56,
    swing: 0.05,
    density: 0.34,
    lead: 'melody',
    drums: false,
    brightness: 0.3,
    chords: [
      [45, 52, 55, 60], // Am7
      [41, 48, 52, 57], // Fmaj7
      [48, 55, 59, 64], // Cmaj7
      [43, 50, 55, 59], // G7
    ],
    bass: [33, 29, 36, 31],
  },
};

const STEPS_PER_BAR = 8;
const LOOKAHEAD = 0.3;
const TICK_MS = 40;

export class MusicEngine {
  /**
   * @param {{ctx?: AudioContext, destination?: AudioNode}} options
   */
  constructor({ ctx = null, destination = null } = {}) {
    this.ctx = ctx;
    this.destination = destination;
    this.enabled = true;
    this.volume = 1;
    this.trackIndex = 0;
    this.playing = false;

    this._out = null;
    this._timer = null;
    this._step = 0;
    this._nextTime = 0;
    this._loopSteps = 32;
    this._def = null;
    this._noise = null;
    this._active = [];
  }

  get tracks() {
    return MUSIC_TRACKS.slice();
  }

  get trackId() {
    return MUSIC_TRACKS[this.trackIndex]?.id || null;
  }

  get trackName() {
    return MUSIC_TRACKS[this.trackIndex]?.name || '';
  }

  get isPlaying() {
    return this.playing;
  }

  /** Attach the engine to a live context (called once the audio is unlocked). */
  attach(ctx, destination) {
    if (!ctx) return;
    if (this.ctx === ctx && this._out) return;
    this.stop();
    this.ctx = ctx;
    this.destination = destination || ctx.destination;
    try {
      const out = ctx.createGain();
      out.gain.value = this.enabled ? 0.16 * this.volume : 0;
      out.connect(this.destination);
      this._out = out;
    } catch {
      this._out = null;
    }
    if (this.playing) {
      // re-create the scheduler for the new context
      this.playing = false;
      this.start(this.trackId);
    }
  }

  /** @param {string} [id] */
  start(id) {
    const ctx = this.ctx;
    if (!ctx || !this._out || !this.enabled) {
      this.playing = false;
      return false;
    }
    if (id) {
      const idx = MUSIC_TRACKS.findIndex((track) => track.id === id);
      if (idx >= 0) this.trackIndex = idx;
    }
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      /* ignore */
    }

    this.stop(true);
    this._def = ARRANGEMENTS[this.trackId] || ARRANGEMENTS.lounge;
    this._loopSteps = this._def.chords.length * STEPS_PER_BAR;
    this._step = 0;
    this._nextTime = ctx.currentTime + 0.08;
    this.playing = true;
    this._timer = setInterval(() => this._tick(), TICK_MS);
    this._tick();
    return true;
  }

  /** @param {boolean} [keepTimer] internal: stop without flushing timers twice */
  stop(keepTimer = false) {
    this.playing = false;
    if (this._timer && !keepTimer) {
      clearInterval(this._timer);
      this._timer = null;
    } else if (this._timer && keepTimer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    try {
      if (this._out && this.ctx) {
        const now = this.ctx.currentTime;
        this._out.gain.cancelScheduledValues(now);
        this._out.gain.setTargetAtTime(0, now, 0.12);
        // restore a working level for the next start()
        this._out.gain.setTargetAtTime(
          this.enabled ? 0.16 * this.volume : 0,
          now + 0.6,
          0.12,
        );
      }
    } catch {
      /* ignore */
    }
  }

  /** Jump to the next track; returns its id. */
  next() {
    this.trackIndex = (this.trackIndex + 1) % MUSIC_TRACKS.length;
    if (this.playing) this.start(this.trackId);
    return this.trackId;
  }

  setEnabled(value) {
    this.enabled = !!value;
    if (!this.enabled) this.stop();
    else if (this.ctx) this.start(this.trackId);
    try {
      if (this._out && this.ctx) {
        this._out.gain.setTargetAtTime(
          this.enabled ? 0.16 * this.volume : 0,
          this.ctx.currentTime,
          0.15,
        );
      }
    } catch {
      /* ignore */
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    try {
      if (this._out && this.ctx) {
        this._out.gain.setTargetAtTime(
          this.enabled ? 0.16 * this.volume : 0,
          this.ctx.currentTime,
          0.1,
        );
      }
    } catch {
      /* ignore */
    }
  }

  /* ---------------------------------------------------------------- */
  /* scheduler                                                        */
  /* ---------------------------------------------------------------- */

  _stepDur() {
    return 60 / (this._def?.bpm || 74) / 2;
  }

  _tick() {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this._out) return;
    try {
      if (ctx.state === 'suspended') return;
      const now = ctx.currentTime;
      let guard = 0;
      while (this._nextTime < now + LOOKAHEAD && guard < 24) {
        this._scheduleStep(this._step, this._nextTime);
        this._step = (this._step + 1) % this._loopSteps;
        this._nextTime += this._stepDur();
        guard += 1;
      }
      if (this._nextTime < now) this._nextTime = now + 0.05; // resync after a stall
    } catch {
      /* ignore */
    }
  }

  _scheduleStep(step, time) {
    const ctx = this.ctx;
    const def = this._def;
    if (!def) return;

    const swingOffset = step % 2 === 1 ? def.swing * this._stepDur() : 0;
    const t = time + swingOffset;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const beat = step % STEPS_PER_BAR;
    const chord = def.chords[bar % def.chords.length];

    // pad: one slow chord per bar
    if (step % STEPS_PER_BAR === 0) {
      this._pad(ctx, t, chord, this._stepDur() * STEPS_PER_BAR, 0.09);
    }

    // bass: root on 1, fifth-ish on 3, a passing note on the "and" of 4
    const root = def.bass[bar % def.bass.length];
    if (beat === 0 || beat === 4) {
      this._bass(ctx, t, root, this._stepDur() * 2.2, 0.16);
    } else if (def.lead === 'melody' && (beat === 6 || beat === 3)) {
      this._bass(ctx, t, root + 7, this._stepDur() * 1.2, 0.1);
    }

    // lead
    if (def.lead === 'arp') {
      if (Math.random() < 0.55) {
        const note = chord[Math.floor(Math.random() * chord.length)] + 12;
        this._pluck(ctx, t, note, this._stepDur() * 1.8, 0.05, def.brightness);
      }
    } else if (def.lead === 'broken') {
      const order = [0, 2, 1, 3, 2, 1, 3, 1];
      const note = chord[order[beat % order.length]] + 12;
      this._pluck(ctx, t, note, this._stepDur() * 2.4, 0.036, def.brightness);
      if (beat === 0) this._pluck(ctx, t, root + 12, 0.9, 0.03, def.brightness * 0.8);
    } else {
      if (Math.random() < def.density) {
        const note = chord[Math.floor(Math.random() * chord.length)] + 12;
        this._pluck(ctx, t, note, this._stepDur() * 1.4, 0.045, def.brightness);
      }
    }

    // brushed snare on 2 and 4
    if (def.drums && (beat === 2 || beat === 6)) {
      this._brush(ctx, t, beat === 6 ? 0.05 : 0.035);
    }
  }

  /* ---------------------------------------------------------------- */
  /* instruments                                                      */
  /* ---------------------------------------------------------------- */

  _noiseBuffer(ctx) {
    if (this._noise) return this._noise;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * 1.5);
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    this._noise = buffer;
    return buffer;
  }

  _track(node) {
    try {
      node.connect(this._out);
    } catch {
      /* ignore */
    }
  }

  _pad(ctx, t, notes, dur, gain) {
    for (const midi of notes) {
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 8;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = freq * 2.002;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      lp.Q.value = 0.4;

      const g = ctx.createGain();
      const peak = gain / notes.length;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.9, dur * 0.5));
      g.gain.exponentialRampToValueAtTime(peak * 0.6, t + dur * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);

      const g2 = ctx.createGain();
      g2.gain.value = 0.18;

      osc.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      this._track(g);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + dur + 0.7);
      osc2.stop(t + dur + 0.7);
    }
  }

  _pluck(ctx, t, midi, dur, gain, brightness = 0.5) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.01;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200 + brightness * 2600, t);
    lp.frequency.exponentialRampToValueAtTime(700, t + dur);
    lp.Q.value = 0.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(gain * 0.3, t + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.4);

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    this._track(g);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
  }

  _bass(ctx, t, midi, dur, gain) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = freq * 2;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const g2 = ctx.createGain();
    g2.gain.value = 0.25;

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    this._track(g);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
  }

  _brush(ctx, t, gain) {
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer(ctx);
    src.playbackRate.value = 1.2;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5200;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(bp);
    bp.connect(g);
    this._track(g);
    src.start(t);
    src.stop(t + 0.14);
  }

  dispose() {
    this.stop();
    this._out = null;
    this._noise = null;
    this._active = [];
  }
}

export default MusicEngine;
