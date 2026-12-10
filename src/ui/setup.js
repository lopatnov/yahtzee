/**
 * Start screen: player count, per-slot name / human-vs-AI / dice material.
 */

import { DiceTable } from '../scene/DiceTable.js';

const FALLBACK_SETS = [
  { id: 'ivory', name: 'Слоновая кость' },
  { id: 'amber', name: 'Янтарь' },
  { id: 'obsidian', name: 'Обсидиан' },
  { id: 'jade', name: 'Нефрит' },
];

/** Swatch colours for the four material sets, in the same order as DICE_SETS. */
const SWATCHES = ['#f4e7c8', '#e0a13c', '#23232b', '#2f6b58'];

const SLOT_DEFAULTS = [
  { name: 'Игрок 1', isBot: false },
  { name: 'Бот 2', isBot: true },
  { name: 'Игрок 3', isBot: false },
  { name: 'Бот 4', isBot: true },
];

/** @returns {{id:string, name:string}[]} */
function diceSets() {
  const sets = DiceTable && Array.isArray(DiceTable.DICE_SETS) ? DiceTable.DICE_SETS : null;
  if (!sets || sets.length === 0) return FALLBACK_SETS;
  return sets.slice(0, 4);
}

/** @param {string} value */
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

/**
 * Render the setup screen into `root`.
 * @param {HTMLElement|null} root
 * @param {{onStart?: (payload: {players: {name:string,isBot:boolean,diceSet:number}[]}) => void}} options
 */
export function renderSetup(root, { onStart } = {}) {
  if (!root) return null;

  const sets = diceSets();
  const slots = SLOT_DEFAULTS.map((slot, index) => ({
    name: slot.name,
    isBot: slot.isBot,
    diceSet: index % sets.length,
  }));
  const state = { count: 1 };

  const slotCard = (slot, index) => `
    <div class="slot ${slot.isBot ? 'is-bot' : ''}" data-slot="${index}">
      <div class="slot-head">
        <span class="slot-index">${index + 1}</span>
        <input
          class="slot-name"
          data-slot="${index}"
          type="text"
          maxlength="18"
          autocomplete="off"
          spellcheck="false"
          aria-label="Имя игрока ${index + 1}"
          value="${escapeHtml(slot.name)}"
        />
      </div>
      <div class="mode-row" role="group" aria-label="Тип игрока ${index + 1}">
        <button type="button" class="mode-btn ${slot.isBot ? '' : 'on'}" data-slot="${index}" data-mode="human">Человек</button>
        <button type="button" class="mode-btn ${slot.isBot ? 'on' : ''}" data-slot="${index}" data-mode="bot">ИИ-бот</button>
      </div>
      <div class="mat-row" role="group" aria-label="Материал костей игрока ${index + 1}">
        ${sets
          .map(
            (set, key) => `<button
              type="button"
              class="mat-btn ${slot.diceSet === key ? 'on' : ''}"
              data-slot="${index}"
              data-set="${key}"
              title="${escapeHtml(set.name)}"
              aria-label="${escapeHtml(set.name)}"
            ><span class="mat-dot" style="--dot:${SWATCHES[key % SWATCHES.length]}"></span></button>`,
          )
          .join('')}
        <span class="mat-name">${escapeHtml(sets[slot.diceSet % sets.length]?.name || '')}</span>
      </div>
    </div>`;

  const paint = () => {
    root.innerHTML = `
      <div class="setup-card">
        <p class="setup-kicker">Винтажный клуб · пять костей · тринадцать раундов</p>
        <h1 class="setup-title">Покер на костях</h1>
        <p class="setup-sub">Классический Yahtzee за одним столом: люди и ИИ-боты по очереди.</p>

        <div class="setup-block">
          <span class="block-label">Количество игроков</span>
          <div class="count-row" id="player-count">
            ${[1, 2, 3, 4]
              .map(
                (n) => `<button type="button" class="count-btn ${state.count === n ? 'on' : ''}" data-count="${n}">${n}</button>`,
              )
              .join('')}
          </div>
        </div>

        <div class="setup-slots" id="setup-slots">
          ${slots
            .slice(0, state.count)
            .map((slot, index) => slotCard(slot, index))
            .join('')}
        </div>

        <button id="start-btn" class="btn btn-roll start-btn" type="button">Начать игру</button>
        <p class="setup-hint">Пробел — бросок. Клик по кости — оставить её. Клик по клетке таблицы — записать очки.</p>
      </div>`;
  };

  root.addEventListener('click', (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target || typeof target.closest !== 'function') return;

    const countBtn = target.closest('.count-btn');
    if (countBtn) {
      const next = Number(countBtn.dataset.count);
      if (next >= 1 && next <= 4 && next !== state.count) {
        state.count = next;
        paint();
      }
      return;
    }

    const modeBtn = target.closest('.mode-btn');
    if (modeBtn) {
      const index = Number(modeBtn.dataset.slot);
      const slot = slots[index];
      if (!slot) return;
      const wantBot = modeBtn.dataset.mode === 'bot';
      if (slot.isBot !== wantBot) {
        const wasDefault = /^(Игрок|Бот) \d+$/.test((slot.name || '').trim());
        slot.isBot = wantBot;
        if (wasDefault || !slot.name) slot.name = defaultNameFor(slot, index);
        paint();
      }
      return;
    }

    const matBtn = target.closest('.mat-btn');
    if (matBtn) {
      const index = Number(matBtn.dataset.slot);
      const setIndex = Number(matBtn.dataset.set);
      const slot = slots[index];
      if (!slot) return;
      if (slot.diceSet !== setIndex) {
        slot.diceSet = setIndex;
        paint();
      }
      return;
    }

    if (target.closest('#start-btn')) {
      const players = slots.slice(0, state.count).map((slot, index) => ({
        name: (slot.name || '').trim() || defaultNameFor(slot, index),
        isBot: !!slot.isBot,
        diceSet: slot.diceSet % sets.length,
      }));
      root.classList.add('leaving');
      onStart?.({ players });
    }
  });

  root.addEventListener('input', (event) => {
    const input = /** @type {HTMLInputElement} */ (event.target);
    if (!input || !input.classList?.contains('slot-name')) return;
    const index = Number(input.dataset.slot);
    if (slots[index]) slots[index].name = input.value;
  });

  paint();

  return { state, slots };
}

/** @param {{isBot:boolean}} slot @param {number} index */
function defaultNameFor(slot, index) {
  return `${slot.isBot ? 'Бот' : 'Игрок'} ${index + 1}`;
}

export default renderSetup;
