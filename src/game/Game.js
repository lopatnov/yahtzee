/**
 * Yahtzee game flow: 1-4 players (human / AI), 13 rounds, up to 3 rolls per turn.
 *
 * The Game owns the state machine and talks to the 3D table through the
 * DiceTable contract only (roll / setHeld / resetHeld / values / ...).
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

const ROUNDS = 13;

/** @param {unknown} value */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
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
      name: (player.name || '').trim() || `Игрок ${index + 1}`,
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
      round: document.getElementById('hud-round'),
      rolls: document.getElementById('hud-rolls'),
      rollBtn: document.getElementById('roll-btn'),
      muteBtn: document.getElementById('mute-btn'),
      banner: document.getElementById('banner'),
      final: document.getElementById('final'),
      confetti: document.getElementById('confetti'),
      musicBtn: document.getElementById('music-btn'),
      musicNextBtn: document.getElementById('music-next-btn'),
      helpBtn: document.getElementById('help-btn'),
      helpPanel: document.getElementById('help-panel'),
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
    this.updateMusicButton();

    this.onKeyDown = (event) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      const tag = (event.target && event.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (document.body.classList.contains('help-open')) return;
      event.preventDefault();
      this.humanRoll();
    };
    document.addEventListener('keydown', this.onKeyDown);
    this.el.rollBtn?.addEventListener('click', () => this.humanRoll());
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

    if (announce) await this.showBanner(`Ход игрока: ${player.name}`, 1500);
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
    if (!player || player.isBot || this.rollsLeft <= 0) return;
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
    if (!this.dice || this.dice.length !== 5) return;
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
    if (!bot || !bot.isBot || this.phase !== 'playing') return;

    this.busy = true;
    try {
      await this.pause(600);
      if (this.phase !== 'playing' || !this.current?.isBot) return;

      this.audio.unlock();
      this.dice = await this.rollDice();
      this.rollsLeft = 2;
      this.afterRoll();

      let guard = 0;
      while (this.phase === 'playing' && this.rollsLeft > 0 && guard < 3) {
        guard += 1;
        const player = this.current;
        const dice = this.dice || [];
        const hold = chooseHold(dice, player.card, this.rollsLeft);
        if (!hold || hold.every(Boolean)) break;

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
      }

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
      const name =
        this.audio.MUSIC_TRACKS.find((track) => track.id === id)?.name || 'Мелодия';
      this.showBanner(`♪ ${name}`, 1200);
    }
  }

  updateMusicButton() {
    const btn = this.el.musicBtn;
    if (!btn) return;
    const playing = this.audio.musicPlaying;
    btn.setAttribute('aria-pressed', String(playing));
    btn.classList.toggle('off', !playing);
    const name = this.audio.musicTrackName || 'Музыка';
    btn.title = playing ? `Музыка: ${name} (нажмите, чтобы выключить)` : 'Музыка выключена';
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    if (this.el.muteBtn) {
      this.el.muteBtn.setAttribute('aria-pressed', String(this.muted));
      this.el.muteBtn.textContent = this.muted ? '×' : '♪';
      this.el.muteBtn.title = this.muted ? 'Звук выключен' : 'Звук включён';
      this.el.muteBtn.classList.toggle('off', this.muted);
    }
  }

  /** Redraw HUD + scorecard from state. */
  render() {
    const player = this.current;

    if (this.el.player) {
      this.el.player.textContent = player ? `${player.name}${player.isBot ? ' · ИИ' : ''}` : '—';
    }
    if (this.el.round) this.el.round.textContent = `${this.round} / ${ROUNDS}`;
    if (this.el.rolls) this.el.rolls.textContent = String(this.rollsLeft);

    if (this.el.rollBtn) {
      const canRoll =
        this.phase === 'playing' && !!player && !player.isBot && this.rollsLeft > 0 && !this.busy;
      this.el.rollBtn.disabled = !canRoll;
      if (this.phase === 'finished') this.el.rollBtn.textContent = 'Партия окончена';
      else if (player?.isBot) this.el.rollBtn.textContent = 'Ход ИИ…';
      else if (this.rollsLeft > 0) this.el.rollBtn.textContent = 'Бросить';
      else this.el.rollBtn.textContent = 'Выберите клетку';
    }

    this.scoreboard.render({
      players: this.players,
      currentIndex: this.currentPlayer,
      dice: this.dice,
      interactive: !!(player && !player.isBot) && this.phase === 'playing',
    });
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
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ru'));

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
          <span class="rank-mode">${entry.isBot ? 'ИИ' : 'человек'}</span>
          <span class="rank-total">${entry.total}</span>
        </li>`,
      )
      .join('');

    root.innerHTML = `<div class="final-card">
      <p class="final-kicker">Партия завершена · ${ROUNDS} раундов</p>
      <h2 class="final-title">Победитель</h2>
      <p id="final-winner" class="final-winner">${escapeHtml(winner ? winner.name : '—')}</p>
      <p class="final-score">${winner ? winner.total : 0} очков${tied ? ' · ничья по очкам' : ''}</p>
      <ol class="final-ranking">${rows}</ol>
      <button id="new-game-btn" class="btn btn-roll" type="button">Новая игра</button>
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
