/**
 * Yahtzee game flow: 1-4 players (human / AI), 13 rounds, up to 3 rolls per turn.
 *
 * The Game owns the state machine and talks to the 3D table through the
 * DiceTable contract only (roll / setHeld / resetHeld / values / ...).
 *
 * Every user-facing string comes from i18n (`t()`), so the HUD, the turn
 * banner and the final screen follow the active locale.
 */

import {
  CATEGORIES,
  chooseCategory,
  chooseHold,
  emptyCard,
  isCardComplete,
  scoreCategory,
  totalScore,
  usedDiceIndices,
} from './rules.js';
import { Scoreboard } from '../ui/scoreboard.js';
import { launchConfetti, stopConfetti } from '../ui/confetti.js';
import { initHelp, openHelp } from '../ui/help.js';
import { audio } from '../scene/audio.js';
import { STRINGS, getLocale, t } from '../i18n.js';

const ROUNDS = 13;

/** @param {string|null|undefined} value */
function escapeHtml(value) {
  return (value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

/**
 * Localized display name for a music track id, falling back to the name the
 * audio engine carries and finally to a generic label.
 * @param {string|null|undefined} id
 * @param {string} [fallback]
 * @returns {string}
 */
function trackLabel(id, fallback) {
  if (id) {
    const label = STRINGS[getLocale()]?.[`music.track.${id}`];
    if (typeof label === 'string' && label) return label;
  }
  return fallback || t('music.fallback');
}

/** Fallback when a scene call fails: a random throw. */
function randomDice() {
  return Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6));
}

export class Game {
  /**
   * @param {{table:any, players:{name:string,isBot:boolean,diceSet:number}[], fast?:boolean}} options
   */
  constructor({ table, players, fast = false }) {
    this.table = table;
    this.fast = fast;
    this.audio = audio;

    this.players = (players || []).map((player, index) => ({
      name:
        (player.name || '').trim() ||
        t(player.isBot ? 'setup.defaultBot' : 'setup.defaultHuman', { n: index + 1 }),
      isBot: !!player.isBot,
      diceSet: Number.isInteger(player.diceSet) ? player.diceSet : index % 4,
      card: emptyCard(),
    }));

    this.phase = 'playing';
    this.round = 1;
    this.currentPlayer = 0;
    this.rollsLeft = 3;
    /** @type {number[]|null} */
    this.dice = null;
    this.busy = false;
    this.yahtzeeShown = false;
    this.muted = false;
    this.ranking = [];
    this.winner = null;

    this.el = {
      hud: document.getElementById('hud'),
      scorecard: document.getElementById('scorecard'),
      player: document.getElementById('hud-player'),
      playerLabel: document.getElementById('hud-player-label'),
      round: document.getElementById('hud-round'),
      roundLabel: document.getElementById('hud-round-label'),
      rolls: document.getElementById('hud-rolls'),
      rollsLabel: document.getElementById('hud-rolls-label'),
      rollBtn: document.getElementById('roll-btn'),
      rollLabel: document.getElementById('roll-label'),
      muteBtn: document.getElementById('mute-btn'),
      banner: document.getElementById('banner'),
      final: document.getElementById('final'),
      confetti: document.getElementById('confetti'),
      musicBtn: document.getElementById('music-btn'),
      musicNextBtn: document.getElementById('music-next-btn'),
      musicVol: document.getElementById('music-vol'),
      helpBtn: document.getElementById('help-btn'),
      helpPanel: document.getElementById('help-panel'),
      linkedin: document.getElementById('linkedin-hud'),
    };

    this.scoreboard = new Scoreboard(document.getElementById('scoreboard'), {
      onPick: (index, catId) => this.pickCategory(index, catId),
      onHover: (catId) => this.hoverCategory(catId),
      onInfo: (catId) => openHelp(catId),
    });

    initHelp({
      panel: this.el.helpPanel,
      button: this.el.helpBtn,
    });
    this.el.musicBtn?.addEventListener('click', () => this.toggleMusic());
    this.el.musicNextBtn?.addEventListener('click', () => this.nextMusic());
    if (this.el.musicVol) {
      this.el.musicVol.value = String(Math.round(this.audio.getMusicVolume() * 100));
      this.el.musicVol.addEventListener('input', () => {
        const pct = Math.max(0, Math.min(100, Number(this.el.musicVol.value) || 0));
        this.audio.musicVolume(pct / 100);
        this.updateMusicVolumeControl();
      });
      // Release pointer focus so Space keeps rolling dice after mouse/touch drag,
      // while keyboard-focused range interaction remains excluded from Space.
      this.el.musicVol.addEventListener('pointerup', () => this.el.musicVol.blur());
    }
    this.applyChromeLabels();
    this.updateMusicButton();

    this.onKeyDown = (event) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      const tag = event.target?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (document.body.classList.contains('help-open')) return;
      event.preventDefault();
      this.humanRoll().catch((error) => console.warn('[yahtzee] human roll failed', error));
    };
    document.addEventListener('keydown', this.onKeyDown);
    this.el.rollBtn?.addEventListener('click', () =>
      this.humanRoll().catch((error) => console.warn('[yahtzee] human roll failed', error)),
    );
    this.el.muteBtn?.addEventListener('click', () => this.toggleMute());

    this.render();
  }

  /** @returns {any} */
  get current() {
    return this.players[this.currentPlayer];
  }

  /** @param {number} ms */
  pause(ms) {
    const scale = this.fast ? 0.12 : 1;
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.round(ms * scale))));
  }

  /**
   * Locale-dependent chrome: chip labels, icon-button titles, LinkedIn link.
   * Cheap enough to repeat on every render, so the HUD also follows a locale
   * switch made while a game is in progress.
   */
  applyChromeLabels() {
    const el = this.el;
    if (el.playerLabel) el.playerLabel.textContent = t('hud.player');
    if (el.roundLabel) el.roundLabel.textContent = t('hud.round');
    if (el.rollsLabel) el.rollsLabel.textContent = t('hud.rolls');

    if (el.helpBtn) {
      const help = t('help.button');
      el.helpBtn.title = help;
      el.helpBtn.setAttribute('aria-label', help);
    }

    if (el.musicNextBtn) {
      const next = t('music.next');
      el.musicNextBtn.title = next;
      el.musicNextBtn.setAttribute('aria-label', next);
    }

    this.updateMusicVolumeControl();

    if (el.muteBtn) {
      const mute = this.muted ? t('sound.off') : t('sound.on');
      el.muteBtn.title = mute;
      el.muteBtn.setAttribute('aria-label', mute);
      el.muteBtn.setAttribute('aria-pressed', String(this.muted));
      el.muteBtn.textContent = this.muted ? '×' : '♪';
      el.muteBtn.classList.toggle('off', this.muted);
    }

    if (el.linkedin) {
      const label = t('linkedin.aria');
      el.linkedin.setAttribute('aria-label', label);
      el.linkedin.title = label;
      el.linkedin.href = t('linkedin.url');
    }
  }

  /** Start the first turn. */
  async start() {
    if (this.phase !== 'playing') return;
    this.el.hud?.classList.remove('hidden');
    this.el.scorecard?.classList.remove('hidden');
    this.audio.unlock();
    // warm pub background music; the HUD button can silence it at any time
    try {
      this.audio.musicPlay();
    } catch (error) {
      console.warn('[yahtzee] music failed to start', error);
    }
    this.applyChromeLabels();
    this.updateMusicButton();
    this.render();
    await this.prepareTurn(true);
  }

  /**
   * Enter the current player's turn: banner, dice material, empty roll zone.
   * @param {boolean} announce
   */
  async prepareTurn(announce = true) {
    const player = this.current;
    if (!player || this.phase !== 'playing') return;

    this.rollsLeft = 3;
    this.dice = null;
    this.yahtzeeShown = false;
    this.busy = false;
    this.render();

    try {
      this.table.highlightDice([]);
      await this.table.resetHeld();
      this.table.setDiceSet(player.diceSet % 4);
    } catch (error) {
      console.warn('[yahtzee] table reset failed', error);
    }

    if (announce) await this.showBanner(t('banner.turn', { name: player.name }), 1500);
    if (this.phase !== 'playing') return;

    this.render();
    if (player.isBot) await this.runBot();
  }

  /**
   * Do one real 3D throw; falls back to random values if the scene fails.
   * @returns {Promise<number[]>}
   */
  async rollDice() {
    try {
      const values = await this.table.roll();
      if (Array.isArray(values) && values.length === 5) return values.slice();
      const fallback = this.table?.values;
      if (Array.isArray(fallback) && fallback.length === 5) return fallback.slice();
      return randomDice();
    } catch (error) {
      console.warn('[yahtzee] dice roll failed, using random values', error);
      return randomDice();
    }
  }

  /** Human roll (button / Space). */
  async humanRoll() {
    if (this.phase !== 'playing' || this.busy) return;
    const player = this.current;
    if (!player || player.isBot || this.rollsLeft <= 0 || !this.hasDiceToRoll()) return;
    if (this.table?.isRolling) return;

    this.busy = true;
    this.audio.unlock();
    this.render();
    try {
      this.dice = await this.rollDice();
      this.rollsLeft = Math.max(0, this.rollsLeft - 1);
      this.afterRoll();
    } finally {
      this.busy = false;
      this.render();
    }
  }

  /** Common post-roll bookkeeping: Yahtzee celebration. */
  afterRoll() {
    const dice = this.dice || [];
    if (dice.length === 5 && dice.every((value) => value === dice[0]) && !this.yahtzeeShown) {
      this.yahtzeeShown = true;
      this.audio.yahtzeeChord();
      try {
        this.table.celebrate();
      } catch (error) {
        console.warn('[yahtzee] celebrate failed', error);
      }
    }
    this.render();
  }

  /**
   * Scoreboard cell click.
   * @param {number} playerIndex
   * @param {string} catId
   */
  async pickCategory(playerIndex, catId) {
    if (this.phase !== 'playing' || this.busy) return;
    if (playerIndex !== this.currentPlayer) return;
    const player = this.current;
    if (!player || player.isBot) return;
    if (this.dice?.length !== 5) return;
    if (player.card[catId] !== null && player.card[catId] !== undefined) return;
    await this.commit(catId, false);
  }

  /**
   * Write the current dice into a category.
   * @param {string} catId
   * @param {boolean} byBot
   */
  async commit(catId, byBot) {
    const player = this.current;
    if (!player || !this.dice) return;
    if (player.card[catId] !== null && player.card[catId] !== undefined) return;

    this.busy = true;
    const value = scoreCategory(catId, this.dice);
    player.card[catId] = value;

    this.audio.score();
    try {
      this.table.highlightDice([]);
    } catch (error) {
      console.warn('[yahtzee] highlight reset failed', error);
    }
    this.render();
    await this.pause(byBot ? 260 : 420);

    this.busy = false;
    await this.advance();
  }

  /** Move to the next player (or finish). */
  async advance() {
    if (this.phase !== 'playing') return;

    if (this.players.every((player) => isCardComplete(player.card))) {
      this.finish();
      return;
    }

    const count = this.players.length;
    const next = (this.currentPlayer + 1) % count;
    if (next === 0) this.round = Math.min(ROUNDS, this.round + 1);
    this.currentPlayer = next;

    if (this.round > ROUNDS) {
      this.finish();
      return;
    }

    this.render();
    await this.prepareTurn(true);
  }

  /** AI turn: three real throws on the table, then a category. */
  async runBot() {
    const bot = this.current;
    if (!bot?.isBot || this.phase !== 'playing') return;

    this.busy = true;
    try {
      await this.pause(600);
      if (this.phase !== 'playing' || !this.current?.isBot) return;

      this.audio.unlock();
      this.dice = await this.rollDice();
      this.rollsLeft = 2;
      this.afterRoll();

      if (await this.rollBotAgain()) await this.rollBotAgain();

      if (this.phase !== 'playing') return;
      await this.pause(500);

      const player = this.current;
      const catId =
        chooseCategory(this.dice || [], player.card) ||
        CATEGORIES.find((cat) => player.card[cat.id] === null)?.id;
      if (!catId) return;

      await this.commit(catId, true);
    } finally {
      this.busy = false;
    }
  }

  /** Perform one bot reroll when the current dice are worth improving. */
  async rollBotAgain() {
    if (this.phase !== 'playing' || this.rollsLeft <= 0) return false;
    const player = this.current;
    const hold = chooseHold(this.dice || [], player.card, this.rollsLeft);
    if (!hold || hold.every(Boolean)) return false;

    hold.forEach((want, index) => {
      try {
        this.table.setHeld(index, !!want);
      } catch (error) {
        console.warn('[yahtzee] setHeld failed', error);
      }
    });
    await this.pause(420);

    this.dice = await this.rollDice();
    this.rollsLeft = Math.max(0, this.rollsLeft - 1);
    this.afterRoll();
    return true;
  }

  /** Show the "next player" banner. @param {string} text @param {number} ms */
  showBanner(text, ms) {
    const banner = this.el.banner;
    if (!banner) return this.pause(ms);
    banner.textContent = text;
    banner.classList.add('show');
    return this.pause(ms).then(() => {
      banner.classList.remove('show');
    });
  }

  /** @param {string|null} catId */
  hoverCategory(catId) {
    if (!catId || !this.dice || this.phase !== 'playing') {
      try {
        this.table.highlightDice([]);
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      this.table.highlightDice(usedDiceIndices(catId, this.dice));
    } catch (error) {
      console.warn('[yahtzee] highlight failed', error);
    }
  }

  toggleMusic() {
    const playing = this.audio.musicToggle();
    if (playing) this.audio.musicPlay(this.audio.musicTrackId);
    this.updateMusicButton();
  }

  nextMusic() {
    const id = this.audio.musicNext();
    this.audio.musicPlay(id);
    this.updateMusicButton();
    if (this.el.banner) {
      const name = trackLabel(id, this.audio.musicTrackName);
      this.showBanner(t('music.nowPlaying', { name }), 1200).catch((error) =>
        console.warn('[yahtzee] music banner failed', error),
      );
    }
  }

  updateMusicButton() {
    const btn = this.el.musicBtn;
    if (!btn) return;
    const playing = this.audio.musicPlaying;
    btn.setAttribute('aria-pressed', String(playing));
    btn.classList.toggle('off', !playing);
    const name = trackLabel(this.audio.musicTrackId, this.audio.musicTrackName);
    const title = playing ? t('music.playing', { name }) : t('music.paused');
    btn.title = title;
    btn.setAttribute('aria-label', title);
  }

  updateMusicVolumeControl() {
    const slider = this.el.musicVol;
    if (!slider) return;
    const pct = Math.max(0, Math.min(100, Math.round(this.audio.getMusicVolume() * 100)));
    slider.value = String(pct);
    const label = t('music.volumeValue', { n: pct });
    slider.title = label;
    slider.setAttribute('aria-label', t('music.volume'));
    slider.setAttribute('aria-valuetext', label);
    slider.style.background = `linear-gradient(90deg, rgba(232, 195, 122, 0.78) ${pct}%, rgba(232, 195, 122, 0.22) ${pct}%)`;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.applyChromeLabels();
  }

  /** Redraw HUD + scorecard from state. */
  render() {
    const player = this.current;

    this.applyChromeLabels();
    this.renderPlayer(player);
    this.renderRollButton(player);

    this.scoreboard.render({
      players: this.players,
      currentIndex: this.currentPlayer,
      dice: this.dice,
      interactive: !!(player && !player.isBot) && this.phase === 'playing',
    });
  }

  /** @param {any} player */
  renderPlayer(player) {
    if (this.el.player) {
      const suffix = player?.isBot ? t('hud.aiSuffix') : '';
      this.el.player.textContent = player ? `${player.name}${suffix}` : '—';
    }
    if (this.el.round) this.el.round.textContent = `${this.round} / ${ROUNDS}`;
    if (this.el.rolls) this.el.rolls.textContent = String(this.rollsLeft);
  }

  /** @param {any} player */
  renderRollButton(player) {
    if (this.el.rollBtn) {
      const canRoll =
        this.phase === 'playing' &&
        !!player &&
        !player.isBot &&
        this.rollsLeft > 0 &&
        !this.busy &&
        this.hasDiceToRoll();
      this.el.rollBtn.disabled = !canRoll;
      let label;
      if (this.phase === 'finished') label = t('roll.finished');
      else if (player?.isBot) label = t('roll.botTurn');
      else if (this.rollsLeft > 0) label = t('roll.btn');
      else label = t('roll.chooseCell');
      this.setRollLabel(label);
    }
  }

  hasDiceToRoll() {
    const held = this.table?.held;
    return !Array.isArray(held) || held.some((isHeld) => !isHeld);
  }

  /**
   * Write the roll button caption without destroying its cup icon.
   * @param {string} label
   */
  setRollLabel(label) {
    const span = this.el.rollLabel || this.el.rollBtn?.querySelector?.('.roll-label');
    if (span) {
      span.textContent = label;
    } else if (this.el.rollBtn) {
      this.el.rollBtn.textContent = label;
    }
  }

  /** Final screen with ranking + confetti. */
  finish() {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this.busy = false;

    this.ranking = this.players
      .map((player, index) => ({
        index,
        name: player.name,
        isBot: player.isBot,
        total: totalScore(player.card),
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, getLocale()));

    this.winner = this.ranking[0] || null;
    this.render();

    try {
      this.table.setInteractive(false);
      this.table.highlightDice([]);
    } catch (error) {
      console.warn('[yahtzee] table shutdown failed', error);
    }

    this.renderFinal();
    this.audio.fanfare();
    if (this.el.confetti) launchConfetti(this.el.confetti, { duration: 9000 });
  }

  renderFinal() {
    const root = this.el.final;
    if (!root) return;
    const winner = this.winner;
    const tied = this.ranking.filter((entry) => entry.total === winner?.total).length > 1;
    const medals = ['🥇', '🥈', '🥉'];

    const rows = this.ranking
      .map(
        (entry, place) => `<li class="rank-row ${place === 0 ? 'winner' : ''}" data-place="${place + 1}">
          <span class="rank-medal">${medals[place] || `${place + 1}.`}</span>
          <span class="rank-name">${escapeHtml(entry.name)}</span>
          <span class="rank-mode">${escapeHtml(t(entry.isBot ? 'final.mode.bot' : 'final.mode.human'))}</span>
          <span class="rank-total">${entry.total}</span>
        </li>`,
      )
      .join('');

    const points = t('final.points', { n: winner ? winner.total : 0 });

    root.innerHTML = `<div class="final-card">
      <p class="final-kicker">${escapeHtml(t('final.kicker', { rounds: ROUNDS }))}</p>
      <h2 class="final-title">${escapeHtml(t('final.winner'))}</h2>
      <p id="final-winner" class="final-winner">${escapeHtml(winner ? winner.name : '—')}</p>
      <p class="final-score">${escapeHtml(points)}${tied ? escapeHtml(t('final.tie')) : ''}</p>
      <ol class="final-ranking">${rows}</ol>
      <button id="new-game-btn" class="btn btn-roll" type="button">${escapeHtml(t('final.newGame'))}</button>
    </div>`;

    root.classList.remove('hidden');
    root.classList.add('show');
    root.querySelector('#new-game-btn')?.addEventListener('click', () => {
      stopConfetti();
      window.location.reload();
    });
  }

  destroy() {
    document.removeEventListener('keydown', this.onKeyDown);
    stopConfetti();
  }
}

export default Game;
