/**
 * 100% procedural Web Audio engine — no sample files.
 *
 * Everything is synthesised on demand: dice knocks (noise burst + resonant
 * body), felt rustle, UI clicks, score chime, the Yahtzee chord and a small
 * fanfare. A synthesised convolution reverb gives the room a little depth.
 *
 * The module never throws: if Web Audio is unavailable (SSR, blocked
 * context, weird browser) every method becomes a silent no-op.
 */

import { MUSIC_TRACKS, MusicEngine } from './music.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const MUSIC_VOLUME_STORAGE_KEY = 'yahtzee:musicVolume';
const DEFAULT_MUSIC_VOLUME = 0.6;

function loadMusicVolume() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY) : null;
    if (raw === null || raw === '') return DEFAULT_MUSIC_VOLUME;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clamp01(parsed) : DEFAULT_MUSIC_VOLUME;
  } catch {
    return DEFAULT_MUSIC_VOLUME;
  }
}

function saveMusicVolume(value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(value));
    }
  } catch {
    /* ignore */
  }
}

class AudioEngine {
  ctx = null;
  master = null;
  dry = null;
  reverb = null;
  noise = null;
  muted = false;
  volume = 0.85;
  _failed = false;
  _lastHit = 0;
  _gestureBound = false;
  /** @type {MusicEngine|null} created once the AudioContext exists */
  music = null;
  /** Music starts automatically the first time audio is unlocked. */
  _musicWanted = false;
  _musicVolume = loadMusicVolume();

  constructor() {
    this._installGestureUnlock();
  }

  /** First pointer/key gesture anywhere unlocks audio, so callers cannot forget. */
  _installGestureUnlock() {
    if (this._gestureBound || typeof window === 'undefined' || !window.addEventListener) return;
    this._gestureBound = true;
    const handler = () => {
      this.unlock();
      window.removeEventListener('pointerdown', handler, true);
      window.removeEventListener('keydown', handler, true);
      window.removeEventListener('touchstart', handler, true);
    };
    window.addEventListener('pointerdown', handler, true);
    window.addEventListener('keydown', handler, true);
    window.addEventListener('touchstart', handler, true);
  }

  /* ---------------------------------------------------------------- */
  /* plumbing                                                         */
  /* ---------------------------------------------------------------- */

  _init() {
    if (this.ctx || this._failed) return this.ctx;
    try {
      const Ctx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
      if (!Ctx) {
        this._failed = true;
        return null;
      }
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 24;
      comp.ratio.value = 5;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;

      master.connect(comp);
      comp.connect(ctx.destination);

      const dry = ctx.createGain();
      dry.gain.value = 1;
      dry.connect(master);

      const reverb = ctx.createConvolver();
      reverb.buffer = this._impulse(ctx, 1.8, 2.4);
      const wet = ctx.createGain();
      wet.gain.value = 0.17;
      reverb.connect(wet);
      wet.connect(master);

      this.ctx = ctx;
      this.master = master;
      this.dry = dry;
      this.reverb = reverb;
      this._ensureMusic();
      return ctx;
    } catch {
      // Audio initialization is optional; leave the engine silent on failure.
      this._failed = true;
      return null;
    }
  }

  /** Runs a synthesis callback, swallowing every possible audio failure. */
  _run(fn) {
    try {
      // Never create the context outside a user gesture: Chrome blocks it and
      // the game would spam the console. unlock() / the gesture listener does.
      const ctx = this.ctx;
      if (!ctx || this.muted || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      fn(ctx, ctx.currentTime);
    } catch (err) {
      /* audio must never break the game */
    }
  }

  _impulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }
    return buffer;
  }

  _noiseBuffer(ctx) {
    if (this.noise) return this.noise;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * 1.2);
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    return buffer;
  }

  _out(node, ctx, wetAmount = 0.35) {
    node.connect(this.dry);
    if (this.reverb && wetAmount > 0) {
      const send = ctx.createGain();
      send.gain.value = wetAmount;
      node.connect(send);
      send.connect(this.reverb);
    }
  }

  /* ---------------------------------------------------------------- */
  /* public API                                                       */
  /* ---------------------------------------------------------------- */

  /** Create / resume the AudioContext. Call from a user gesture. */
  unlock() {
    try {
      const ctx = this._init();
      if (!ctx) return;
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
      if (this._musicWanted) {
        const engine = this._ensureMusic();
        if (engine && !engine.isPlaying) engine.start(engine.trackId);
      }
    } catch (err) {
      /* ignore */
    }
  }

  /** Dice knock. `intensity` 0..1, throttled so a pile-up never spams. */
  diceHit(intensity = 0.5) {
    this._run((ctx, now) => {
      if (now - this._lastHit < 0.045) return;
      this._lastHit = now;
      const i = clamp01(intensity);
      const amp = 0.07 + i * i * 0.55;
      const decay = 0.07 + 0.09 * i;

      // click transient: band-passed noise
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(ctx);
      src.playbackRate.value = 0.75 + Math.random() * 0.6;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500 + Math.random() * 1800;
      bp.Q.value = 0.85;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(amp, now + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      src.connect(bp);
      bp.connect(ng);
      this._out(ng, ctx, 0.22 + i * 0.2);
      src.start(now);
      src.stop(now + decay + 0.08);

      // ivory "body" resonance
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const f0 = 210 + Math.random() * 170;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.55, now + decay * 1.3);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.exponentialRampToValueAtTime(amp * 0.5, now + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, now + decay * 1.3);
      osc.connect(og);
      this._out(og, ctx, 0.18);
      osc.start(now);
      osc.stop(now + decay * 1.4 + 0.05);
    });
  }

  /** Cloth rustle when the dice leave the hand. */
  feltRustle() {
    this._run((ctx, now) => {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(ctx);
      src.playbackRate.value = 0.6;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600, now);
      bp.frequency.exponentialRampToValueAtTime(700, now + 0.34);
      bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.16, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.40);
      src.connect(bp);
      bp.connect(g);
      this._out(g, ctx, 0.4);
      src.start(now);
      src.stop(now + 0.5);
    });
  }

  /** Bright arpeggio for a Yahtzee (five of a kind). */
  yahtzeeChord() {
    this._run((ctx, now) => {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, n) => {
        const t = now + n * 0.075;
        [1, 2, 3].forEach((mult, k) => {
          const osc = ctx.createOscillator();
          osc.type = k === 0 ? 'triangle' : 'sine';
          osc.frequency.value = freq * mult;
          const g = ctx.createGain();
          const peak = 0.18 / (k + 1);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1 - k * 0.25);
          osc.connect(g);
          this._out(g, ctx, 0.55);
          osc.start(t);
          osc.stop(t + 1.2);
        });
      });
    });
  }

  /** Soft UI click. */
  click() {
    this._run((ctx, now) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.035);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.09, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(g);
      this._out(g, ctx, 0.12);
      osc.start(now);
      osc.stop(now + 0.09);
    });
  }

  /** Two-note "scored" chime. */
  score() {
    this._run((ctx, now) => {
      [
        [784, 0],
        [1174.7, 0.085],
      ].forEach(([freq, offset]) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(g);
        this._out(g, ctx, 0.45);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    });
  }

  /** Short winning fanfare. */
  fanfare() {
    this._run((ctx, now) => {
      const seq = [
        [392.0, 0.0, 0.22],
        [523.25, 0.18, 0.22],
        [659.25, 0.36, 0.24],
        [783.99, 0.54, 0.3],
        [1046.5, 0.78, 0.75],
      ];
      seq.forEach(([freq, offset, dur]) => {
        const t = now + offset;
        [1, 1.005].forEach((detune) => {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = freq * detune;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(900, t);
          lp.frequency.linearRampToValueAtTime(4200, t + 0.08);
          lp.frequency.exponentialRampToValueAtTime(1600, t + dur);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.075, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(lp);
          lp.connect(g);
          this._out(g, ctx, 0.5);
          osc.start(t);
          osc.stop(t + dur + 0.05);
        });
      });
    });
  }

  /** Mute / unmute everything. */
  setMuted(muted) {
    this.muted = !!muted;
    try {
      if (this.master && this.ctx) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.02);
      }
    } catch (err) {
      /* ignore */
    }
  }

  get isMuted() {
    return this.muted;
  }

  setVolume(v) {
    this.volume = clamp01(v);
    this.setMuted(this.muted);
  }

  /* ---------------------------------------------------------------- */
  /* music                                                            */
  /* ---------------------------------------------------------------- */

  /** Lazily build (or re-attach) the music engine on the live context. */
  _ensureMusic() {
    try {
      if (!this.ctx || !this.dry) return null;
      if (!this.music) {
        this.music = new MusicEngine({ ctx: this.ctx, destination: this.dry });
        this.music.setVolume(this._musicVolume);
      } else {
        this.music.attach(this.ctx, this.dry);
      }
      return this.music;
    } catch {
      return null;
    }
  }

  /** All available tracks: [{id, name}]. */
  get MUSIC_TRACKS() {
    return MUSIC_TRACKS.slice();
  }

  get musicPlaying() {
    return !!this.music?.isPlaying;
  }

  get musicEnabled() {
    return this.music ? this.music.enabled : true;
  }

  get musicTrackId() {
    return this.music?.trackId || MUSIC_TRACKS[0].id;
  }

  get musicTrackName() {
    return this.music?.trackName || MUSIC_TRACKS[0].name;
  }

  /** Start a track (default: the current one). Safe without a gesture. */
  musicPlay(id) {
    this._musicWanted = true;
    const ctx = this._init();
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const engine = this._ensureMusic();
    if (!engine) {
      // AudioContext exists but the engine could not attach — retry on unlock.
      return false;
    }
    if (!engine.enabled) engine.setEnabled(true);
    return engine.start(id || engine.trackId);
  }

  /** Switch to the next track; returns its id. */
  musicNext() {
    const engine = this._ensureMusic();
    if (!engine) return MUSIC_TRACKS[0].id;
    const id = engine.next();
    if (!this.musicPlaying) this.musicPlay(id);
    return id;
  }

  /** Play/pause music. Returns true when music is now playing. */
  musicToggle() {
    const engine = this._ensureMusic();
    if (!engine) return false;
    if (engine.isPlaying) {
      engine.stop();
      this._musicWanted = false;
      return false;
    }
    this._musicWanted = true;
    return this.musicPlay(engine.trackId);
  }

  /** Enable/disable music without losing the chosen track. */
  musicSetEnabled(value) {
    this._musicWanted = !!value;
    const engine = this._ensureMusic();
    if (!engine) return this._musicWanted;
    if (value) this.musicPlay(engine.trackId);
    else engine.stop();
    return this._musicWanted;
  }

  /** Music loudness 0..1 (independent of the master volume). */
  getMusicVolume() {
    return this.music ? this.music.volume : this._musicVolume;
  }

  /** Music loudness 0..1 (independent of the master volume). */
  musicVolume(v) {
    const parsed = Number(v);
    const next = clamp01(Number.isFinite(parsed) ? parsed : 0);
    this._musicVolume = next;
    saveMusicVolume(next);
    const engine = this._ensureMusic();
    if (engine) engine.setVolume(next);
  }
}

export const audio = new AudioEngine();
export { AudioEngine };
export default audio;
