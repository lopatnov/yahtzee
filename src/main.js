/**
 * Entry point: boots the setup screen, creates the 3D table and starts the game.
 */

import './styles.scss';
import { DiceTable } from './scene/DiceTable.js';
import { audio } from './scene/audio.js';
import { Game } from './game/Game.js';
import { renderSetup } from './ui/setup.js';
import { initLocale } from './i18n.js';

const params = new URLSearchParams(window.location.search);
const fast = params.get('fast') === '1';

// Language first: it also sets <html lang>, the document title and the meta
// description, so the setup screen renders already localized.
initLocale();

/** Exposed for tests / debugging. */
window.__yahtzee = {
  game: { phase: 'setup', round: 0, currentPlayer: 0, players: [] },
  table: null,
};

/** @type {any} */
let table = null;
/** @type {any} */
let game = null;
let started = false;

/**
 * Minimal stand-in used when WebGL is unavailable, so the rules and the flow
 * still work (random dice, no visuals).
 */
function createFallbackTable() {
  const values = [1, 1, 1, 1, 1];
  const held = [false, false, false, false, false];
  return {
    values,
    held,
    isRolling: false,
    firstRender: Promise.resolve(),
    async roll() {
      this.isRolling = true;
      await new Promise((resolve) => setTimeout(resolve, 350));
      for (let i = 0; i < 5; i += 1) {
        if (!held[i]) values[i] = 1 + Math.floor(Math.random() * 6);
      }
      this.isRolling = false;
      return values.slice();
    },
    toggleHeld(index) {
      held[index] = !held[index];
    },
    setHeld(index, value) {
      held[index] = !!value;
    },
    isHeld(index) {
      return held[index];
    },
    setInteractive() {},
    highlightDice() {},
    setDiceSet() {},
    setTimeScale() {},
    celebrate() {},
    async resetHeld() {
      held.fill(false);
    },
  };
}

function ensureTable() {
  if (table) return table;
  const container = document.getElementById('stage');
  try {
    table = new DiceTable(container, { timeScale: fast ? 4 : 1 });
  } catch (error) {
    console.warn('[yahtzee] 3D table unavailable, using a placeholder table', error);
    table = createFallbackTable();
  }
  window.__yahtzee.table = table;
  return table;
}

/** Above this width the scorecard is docked on the right and eats canvas space. */
const DOCKED_PANEL_MIN_WIDTH = 900;
/** Breathing room between the table and the panel edge. */
const VIEW_INSET_MARGIN = 16;

/**
 * Keep the dice clear of the scorecard: when the panel is docked on the right
 * (wide screens, panel visible) reserve its width on the canvas so the table
 * recentres in the free area. On narrow screens the panel is a bottom sheet and
 * the full width stays usable, so the inset goes back to 0.
 */
function updateViewInset() {
  if (!table || typeof table.setViewInset !== 'function') return;
  let inset = 0;
  const panel = document.getElementById('scorecard');
  const wide = window.innerWidth > DOCKED_PANEL_MIN_WIDTH;
  // note: offsetParent is always null for position: fixed, so measure instead
  const visible = !!panel && !panel.classList.contains('hidden');
  if (wide && visible) {
    const rect = panel.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      // width plus the gap the panel leaves on the right edge of the viewport
      const occupied = window.innerWidth - rect.left;
      inset = Math.round(occupied) + VIEW_INSET_MARGIN;
    }
  }
  table.setViewInset(inset);
}

let insetRaf = 0;
function queueViewInset() {
  if (insetRaf) return;
  const run = () => {
    insetRaf = 0;
    updateViewInset();
  };
  insetRaf =
    typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 16);
}

function waitForPaint() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

async function startGame(players) {
  if (started) return;
  started = true;

  audio.unlock();

  try {
    await waitForPaint();

    const setup = document.getElementById('setup');
    const stageContainer = document.getElementById('stage');
    stageContainer?.classList.add('is-loading');
    setup?.classList.add('hidden');

    await waitForPaint();

    const stage = ensureTable();

    // Clicking a die toggles "held" — only after the first roll of the turn.
    game = new Game({ table: stage, players, fast });
    window.__yahtzee.game = game;

    if (typeof stage.onDieClick === 'function') {
      stage.onDieClick((index) => {
        if (game?.phase !== 'playing' || game.busy) return;
        const player = game.current;
        if (!player || player.isBot) return;
        // Allow unholding a die even when game.dice is null (e.g. after scoring).
        // New holds require dice to exist (first throw must happen first).
        // New holds need a roll first; unholding is always allowed.
        if (!game.dice && !stage.isHeld(index)) return;
        audio.unlock();
        audio.click();
        stage.toggleHeld(index);
        game.render();
      });
    }

    // Clicking the cup starts a roll (same behaviour as #roll-btn)
    if (typeof stage.onCupClick === 'function') {
      stage.onCupClick(() => {
        if (game && !game.busy && game.phase === 'playing' && game.current && !game.current.isBot && game.rollsLeft > 0 && !stage.isRolling) {
          game.humanRoll().catch((error) => console.warn('[yahtzee] human roll failed', error));
        }
      });
    }

    await stage.firstRender;
    await waitForPaint();
    const gameStart = game.start();
    updateViewInset();
    window.addEventListener('resize', queueViewInset);
    window.addEventListener('orientationchange', queueViewInset);
    if (typeof ResizeObserver !== 'undefined' && document.getElementById('scorecard')) {
      new ResizeObserver(() => queueViewInset()).observe(document.getElementById('scorecard'));
    }

    stageContainer?.classList.remove('is-loading');
    await gameStart;
  } catch (error) {
    started = false;
    if (typeof table?.dispose === 'function') table.dispose();
    table = null;
    window.__yahtzee.table = null;
    document.getElementById('setup')?.classList.remove('hidden');
    document.getElementById('hud')?.classList.add('hidden');
    document.getElementById('scorecard')?.classList.add('hidden');
    document.getElementById('stage')?.classList.remove('is-loading');
    throw error;
  }
}

const setupEl = document.getElementById('setup');
renderSetup(setupEl, { onStart: ({ players }) => startGame(players) });
