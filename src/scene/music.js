/**
 * Procedural pub music — 100% synthesised, no audio files.
 *
 * Short loops (8–16 bars) in a warm late-night lounge mood, led by a festive
 * arrangement of Carol of the Bells (Щедрик). A look-ahead scheduler queues
 * notes on the AudioContext clock, so timing does not depend on the render loop.
 * Everything is deliberately quiet: the music sits far below the dice and UI
 * sounds.
 *
 * The engine never throws; if the context is missing or suspended it silently
 * does nothing and retries on the next start().
 */

const midiToFreq = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Max output gain for background music at volume = 1 (0..1 slider scales this). */
const MUSIC_BASE_GAIN = 0.36;
const DEFAULT_MUSIC_VOLUME = 0.6;

/** Tracks offered in the HUD. Ids must stay stable — the UI stores them. */
export const MUSIC_TRACKS = [
  { id: 'carol', name: 'Щедрик' },
  { id: 'lounge', name: 'Лаунж у стойки' },
  { id: 'piano', name: 'Тихий рояль' },
  { id: 'jazz', name: 'Джем в баре' },
  { id: 'ballad', name: 'Ночная баллада' },
];

/**
 * Iconic 4-note ostinato from Mykola Leontovych's "Shchedryk" (E minor, 3/4):
 * G4 (quarter), F#4 (eighth), G4 (eighth), E4 (quarter).
 * Encoded as [stepOffset, midi, durationInEighthSteps].
 */
const SHCHEDRYK_OSTINATO = [
  [0, 67, 2],
  [2, 66, 1],
  [3, 67, 1],
  [4, 64, 2],
];

const SHCHEDRYK_THIRDS = [
  [0, 71, 2],
  [2, 69, 1],
  [3, 71, 1],
  [4, 67, 2],
];

const SHCHEDRYK_HIGH = [
  [0, 79, 2],
  [2, 78, 1],
  [3, 79, 1],
  [4, 76, 2],
];

const GAILY_1 = [
  [0, 76, 2],
  [2, 76, 1],
  [3, 76, 1],
  [4, 74, 1],
  [5, 72, 1],
];

const GAILY_2 = [
  [0, 71, 2],
  [2, 71, 1],
  [3, 71, 1],
  [4, 69, 1],
  [5, 67, 1],
];

const GAILY_3 = [
  [0, 69, 2],
  [2, 69, 1],
  [3, 69, 1],
  [4, 71, 1],
  [5, 69, 1],
];

const CLIMB_RUN = [
  [0, 59, 1],
  [1, 61, 1],
  [2, 63, 1],
  [3, 64, 1],
  [4, 66, 1],
  [5, 67, 1],
];

const DING_DONG = [
  [0, 76, 3],
  [3, 71, 3],
];

const EM_PAD = [52, 59, 64, 67];
const EM_D_PAD = [50, 59, 64, 67];
const CMAJ7_PAD = [48, 55, 59, 64];
const EM_B_PAD = [47, 52, 59, 64];
const EM_OPEN = [40, 52, 59, 64];

/**
 * One entry per track: either chord-based jazz/lounge voicings (4/4, 8 steps
 * per bar) or an explicit bar-by-bar pattern (`bars`, custom `stepsPerBar`).
 */
const ARRANGEMENTS = {
  carol: {
    bpm: 134,
    swing: 0,
    stepsPerBar: 6,
    brightness: 0.48,
    bars: [
      // Bars 1–4: opening ostinato over a quiet Em pad
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_OSTINATO },
      { chord: EM_PAD, bass: null, melody: SHCHEDRYK_OSTINATO },
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_OSTINATO },
      { chord: EM_PAD, bass: null, melody: SHCHEDRYK_OSTINATO },
      // Bars 5–8: descending bass (E-D-C-B) & upper bell counter-melody
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_OSTINATO, chime: [[0, 76, 6]] },
      { chord: EM_D_PAD, bass: 50, melody: SHCHEDRYK_OSTINATO, chime: [[0, 74, 6]] },
      { chord: CMAJ7_PAD, bass: 48, melody: SHCHEDRYK_OSTINATO, chime: [[0, 72, 6]] },
      { chord: EM_B_PAD, bass: 47, melody: SHCHEDRYK_OSTINATO, chime: [[0, 71, 6]] },
      // Bars 9–12: two-part choral thirds ("Oh how they pound")
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_THIRDS, chime: SHCHEDRYK_OSTINATO },
      { chord: EM_D_PAD, bass: 50, melody: SHCHEDRYK_THIRDS, chime: SHCHEDRYK_OSTINATO },
      { chord: CMAJ7_PAD, bass: 48, melody: SHCHEDRYK_THIRDS, chime: SHCHEDRYK_OSTINATO },
      { chord: [47, 54, 59, 66], bass: 47, melody: SHCHEDRYK_THIRDS, chime: SHCHEDRYK_OSTINATO },
      // Bars 13–16: soaring theme ("Gaily they ring, while people sing")
      { chord: [45, 52, 55, 60], bass: 45, melody: GAILY_1 },
      { chord: [43, 52, 59, 64], bass: 43, melody: GAILY_2 },
      { chord: [42, 52, 57, 60], bass: 42, melody: GAILY_3 },
      { chord: EM_OPEN, bass: 40, melody: SHCHEDRYK_OSTINATO },
      // Bars 17–20: repeat with warm inner chime pedal
      { chord: CMAJ7_PAD, bass: 48, melody: GAILY_1, chime: [[0, 64, 6]] },
      { chord: EM_B_PAD, bass: 47, melody: GAILY_2, chime: [[0, 67, 6]] },
      { chord: [45, 52, 57, 60], bass: 45, melody: GAILY_3, chime: [[0, 66, 6]] },
      { chord: EM_OPEN, bass: 40, melody: SHCHEDRYK_OSTINATO, chime: [[0, 71, 6]] },
      // Bars 21–24: ascending melodic-minor run into the climax
      { chord: EM_B_PAD, bass: 47, melody: CLIMB_RUN },
      {
        chord: [45, 52, 57, 60],
        bass: 45,
        melody: [
          [0, 69, 1],
          [1, 71, 1],
          [2, 69, 1],
          [3, 67, 1],
          [4, 66, 2],
        ],
      },
      { chord: [47, 54, 59, 66], bass: 47, melody: CLIMB_RUN },
      {
        chord: EM_OPEN,
        bass: 40,
        melody: [
          [0, 69, 1],
          [1, 71, 1],
          [2, 73, 1],
          [3, 75, 1],
          [4, 76, 2],
        ],
      },
      // Bars 25–28: high-octave climax ("On, on they send")
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_HIGH, chime: SHCHEDRYK_OSTINATO },
      { chord: EM_D_PAD, bass: 50, melody: SHCHEDRYK_HIGH, chime: SHCHEDRYK_OSTINATO },
      { chord: CMAJ7_PAD, bass: 48, melody: SHCHEDRYK_HIGH, chime: SHCHEDRYK_OSTINATO },
      { chord: EM_B_PAD, bass: 47, melody: SHCHEDRYK_HIGH, chime: SHCHEDRYK_OSTINATO },
      // Bars 29–32: "Ding, dong" chimes settling back to the opening motif
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_OSTINATO, chime: DING_DONG },
      { chord: [47, 54, 59, 64], bass: 47, melody: SHCHEDRYK_OSTINATO, chime: DING_DONG },
      { chord: EM_PAD, bass: 52, melody: SHCHEDRYK_OSTINATO, chime: DING_DONG },
      {
        chord: EM_OPEN,
        bass: 40,
        melody: [
          [0, 67, 2],
          [2, 66, 1],
          [3, 67, 1],
          [4, 64, 4],
        ],
        chime: [[0, 76, 6]],
      },
    ],
  },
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
    this.volume = DEFAULT_MUSIC_VOLUME;
    this.trackIndex = 0;
    this.playing = false;

    this._out = null;
    this._timer = null;
    this._step = 0;
    this._nextTime = 0;
    this._stepsPerBar = STEPS_PER_BAR;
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
      out.gain.value = this.enabled ? MUSIC_BASE_GAIN * this.volume : 0;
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
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    this.stop();
    this._def = ARRANGEMENTS[this.trackId] || ARRANGEMENTS.carol;
    this._stepsPerBar = this._def.stepsPerBar || STEPS_PER_BAR;
    const barCount = this._def.bars ? this._def.bars.length : this._def.chords.length;
    this._loopSteps = barCount * this._stepsPerBar;
    this._step = 0;
    this._nextTime = ctx.currentTime + 0.08;
    this.playing = true;
    this._timer = setInterval(() => this._tick(), TICK_MS);
    this._tick();
    return true;
  }

  stop() {
    this.playing = false;
    if (this._timer) {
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
          this.enabled ? MUSIC_BASE_GAIN * this.volume : 0,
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
          this.enabled ? MUSIC_BASE_GAIN * this.volume : 0,
          this.ctx.currentTime,
          0.15,
        );
      }
    } catch {
      /* ignore */
    }
  }

  setVolume(v) {
    const parsed = Number(v);
    this.volume = Math.max(0, Math.min(1, Number.isFinite(parsed) ? parsed : 0));
    try {
      if (this._out && this.ctx) {
        this._out.gain.setTargetAtTime(
          this.enabled ? MUSIC_BASE_GAIN * this.volume : 0,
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
    const stepsPerBar = this._stepsPerBar || STEPS_PER_BAR;
    const bar = Math.floor(step / stepsPerBar);
    const beat = step % stepsPerBar;

    if (def.bars) {
      this._scheduleBarStep(ctx, t, beat, def.bars[bar % def.bars.length], stepsPerBar, def);
      return;
    }

    const chord = def.chords[bar % def.chords.length];

    // pad: one slow chord per bar
    if (beat === 0) {
      this._pad(ctx, t, chord, this._stepDur() * stepsPerBar, 0.09);
    }

    // bass: root on 1, fifth-ish on 3, a passing note on the "and" of 4
    const root = def.bass[bar % def.bass.length];
    if (beat === 0 || beat === 4) {
      this._bass(ctx, t, root, this._stepDur() * 2.2, 0.16);
    } else if (def.lead === 'melody' && (beat === 6 || beat === 3)) {
      this._bass(ctx, t, root + 7, this._stepDur() * 1.2, 0.1);
    }

    this._scheduleLead(ctx, t, beat, chord, root, def);

    // brushed snare on 2 and 4
    if (def.drums && (beat === 2 || beat === 6)) {
      this._brush(ctx, t, beat === 6 ? 0.05 : 0.035);
    }
  }

  _scheduleBarStep(ctx, t, beat, barDef, stepsPerBar, def) {
    const stepDur = this._stepDur();

    if (beat === 0 && barDef.chord) {
      this._pad(ctx, t, barDef.chord, stepDur * stepsPerBar, 0.075);
    }

    if (beat === 0 && barDef.bass != null) {
      this._bass(ctx, t, barDef.bass, stepDur * (stepsPerBar * 0.85), 0.14);
    }

    const voices = [
      [barDef.melody, 1.25, 0.048, def.brightness],
      [barDef.chime, 1.15, 0.034, (def.brightness || 0.5) * 0.8],
    ];
    for (const [events, sustain, gain, brightness] of voices) {
      if (!events) continue;
      for (const [evStep, midi, durSteps] of events) {
        if (evStep === beat) {
          this._bell(ctx, t, midi, stepDur * durSteps * sustain, gain, brightness);
        }
      }
    }
  }

  _scheduleLead(ctx, t, beat, chord, root, def) {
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
    } else if (Math.random() < def.density) {
      const note = chord[Math.floor(Math.random() * chord.length)] + 12;
      this._pluck(ctx, t, note, this._stepDur() * 1.4, 0.045, def.brightness);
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
    this._tone(ctx, t, midi, dur, gain, {
      osc1: 'triangle',
      osc2: 'sine',
      ratio2: 2.01,
      lpStart: 1200 + brightness * 2600,
      lpEnd: 700,
      q: 0.9,
      attack: 0.012,
      g2Peak: gain * 0.3,
      g2Dur: dur * 0.4,
      tail: 0.05,
    });
  }

  /** Warm celesta / music-box tone used for melodic holiday motifs. */
  _bell(ctx, t, midi, dur, gain, brightness = 0.5) {
    this._tone(ctx, t, midi, dur, gain, {
      osc1: 'sine',
      osc2: 'triangle',
      ratio2: 2,
      lpStart: 1600 + brightness * 2200,
      lpEnd: 900,
      q: 0.6,
      attack: 0.01,
      midGain: gain * 0.45,
      g2Peak: gain * 0.22,
      g2Dur: dur * 0.3,
      tail: 0.06,
    });
  }

  _tone(ctx, t, midi, dur, gain, opts) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = opts.osc1;
    osc.frequency.value = freq;

    const osc2 = ctx.createOscillator();
    osc2.type = opts.osc2;
    osc2.frequency.value = freq * opts.ratio2;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(opts.lpStart, t);
    lp.frequency.exponentialRampToValueAtTime(opts.lpEnd, t + dur);
    lp.Q.value = opts.q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + opts.attack);
    if (opts.midGain) {
      g.gain.exponentialRampToValueAtTime(opts.midGain, t + dur * 0.35);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(opts.g2Peak, t + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + opts.g2Dur);

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    this._track(g);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + opts.tail);
    osc2.stop(t + dur + opts.tail);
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
