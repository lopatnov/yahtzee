/**
 * Start screen: player count, per-slot name / human-vs-AI / dice material.
 *
 * Every user-facing string comes from `src/i18n.js`, and the card carries a
 * small language switcher plus an unobtrusive link to the author's LinkedIn.
 */

import { DiceTable } from '../scene/DiceTable.js';
import { LOCALES, STRINGS, applyDocumentStrings, getLocale, setLocale, t } from '../i18n.js';

/** Material sets used when the 3D table is unavailable; labels come from i18n. */
const FALLBACK_SETS = [{ id: 'ivory' }, { id: 'amber' }, { id: 'obsidian' }, { id: 'jade' }];

/** Swatch colours for the four material sets, in the same order as DICE_SETS. */
const SWATCHES = ['#f4e7c8', '#e0a13c', '#23232b', '#2f6b58'];

/** Slot order is fixed: human and bot seats alternate. */
const SLOT_DEFAULTS = [
  { isBot: false },
  { isBot: true },
  { isBot: false },
  { isBot: true },
];

/**
 * Card-local styling for the controls added for i18n. Scoped to `.setup-card`
 * so it cannot leak into the in-game panels.
 */
const CARD_STYLE = `
  .setup-card .lang-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .setup-card .lang-btn {
    min-width: 3.1rem;
    height: 2.2rem;
    padding: 0 0.85rem;
    font-family: inherit;
    font-size: 0.76rem;
    letter-spacing: 0.06em;
    color: rgba(243, 233, 214, 0.62);
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(232, 195, 122, 0.24);
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.18s ease;
  }
  .setup-card .lang-btn:hover {
    border-color: #e8c37a;
    color: #f3e9d6;
  }
  .setup-card .lang-btn.on {
    color: #1c1409;
    border-color: rgba(255, 236, 190, 0.8);
    background: linear-gradient(180deg, #f3d99d, #e8c37a 55%, #b78c3f);
    box-shadow: 0 0 20px rgba(232, 195, 122, 0.22);
  }
  .setup-card .setup-foot {
    margin: 0.55rem 0 0;
    text-align: center;
    font-size: 0.7rem;
    line-height: 1.4;
  }
  .setup-card .linkedin-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: rgba(243, 233, 214, 0.38);
    text-decoration: none;
    transition: color 0.18s ease;
  }
  .setup-card .linkedin-link:hover,
  .setup-card .linkedin-link:focus-visible {
    color: rgba(232, 195, 122, 0.85);
  }
  .setup-card .linkedin-badge {
    display: grid;
    place-items: center;
    width: 1.05rem;
    height: 1.05rem;
    border-radius: 3px;
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0;
    color: rgba(243, 233, 214, 0.55);
    border: 1px solid rgba(232, 195, 122, 0.3);
    transition: all 0.18s ease;
  }
  .setup-card .linkedin-link:hover .linkedin-badge,
  .setup-card .linkedin-link:focus-visible .linkedin-badge {
    color: #1c1409;
    background: #e8c37a;
    border-color: #e8c37a;
  }
`;

/** @returns {{id:string, name?:string}[]} */
function diceSets() {
  const sets = DiceTable && Array.isArray(DiceTable.DICE_SETS) ? DiceTable.DICE_SETS : null;
  if (!sets || sets.length === 0) return FALLBACK_SETS;
  return sets.slice(0, 4);
}

/** Localized material name, falling back to the texture's own label. @param {{id:string, name?:string}} set */
function diceSetName(set) {
  if (!set) return '';
  const key = `diceSet.${set.id}`;
  const dict = STRINGS[getLocale()] || {};
  return dict[key] || STRINGS.en?.[key] || set.name || '';
}

/** @param {unknown} value */
function escapeHtml(value) {
  const text =
    value === null ||
    value === undefined ||
    typeof value === 'object' ||
    typeof value === 'function'
      ? ''
      : String(value);
  return text.replace(/[&<>"']/g, (ch) => {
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

/** @param {{isBot:boolean}} slot @param {number} index */
function defaultNameFor(slot, index) {
  return t(slot.isBot ? 'setup.defaultBot' : 'setup.defaultHuman', { n: index + 1 });
}

/**
 * Default slot names in every locale, so a name left untouched (even before a
 * language switch) is still recognised as "not customised".
 * @param {number} index
 * @returns {string[]}
 */
function allDefaultNames(index) {
  const n = String(index + 1);
  /** @type {string[]} */
  const names = [];
  for (const code of LOCALES) {
    const dict = STRINGS[code] || {};
    for (const key of ['setup.defaultHuman', 'setup.defaultBot']) {
      const template = dict[key];
      if (typeof template === 'string') names.push(template.replace('{n}', n));
    }
  }
  return names;
}

/** @param {{name:string}} slot @param {number} index */
function isDefaultName(slot, index) {
  const name = (slot.name || '').trim();
  if (!name) return true;
  return allDefaultNames(index).includes(name);
}

/** @param {number} count @param {number} selected */
function countButtonHtml(count, selected) {
  return `<button type="button" class="count-btn ${selected === count ? 'on' : ''}" data-count="${count}">${count}</button>`;
}

/** @param {string} code */
function languageButtonHtml(code) {
  return `<button type="button" class="lang-btn ${code === getLocale() ? 'on' : ''}" data-lang="${code}">${escapeHtml(t(`lang.${code}`))}</button>`;
}

/** @param {HTMLElement} button @param {{count:number}} state @param {() => void} paint */
function selectPlayerCount(button, state, paint) {
  const next = Number(button.dataset.count);
  if (!(next >= 1 && next <= 4) || next === state.count) return;
  state.count = next;
  paint();
}

/**
 * @param {HTMLElement} button
 * @param {{name:string,isBot:boolean,diceSet:number}[]} slots
 * @param {() => void} paint
 */
function selectLanguage(button, slots, paint) {
  const code = button.dataset.lang;
  if (!code || code === getLocale()) return;
  setLocale(code);
  slots.forEach((slot, index) => {
    if (isDefaultName(slot, index)) slot.name = defaultNameFor(slot, index);
  });
  paint();
  applyDocumentStrings();
}

/**
 * @param {HTMLElement} button
 * @param {{name:string,isBot:boolean,diceSet:number}[]} slots
 * @param {() => void} paint
 */
function selectPlayerMode(button, slots, paint) {
  const index = Number(button.dataset.slot);
  const slot = slots[index];
  if (!slot) return;
  const wantBot = button.dataset.mode === 'bot';
  if (slot.isBot === wantBot) return;
  const wasDefault = isDefaultName(slot, index);
  slot.isBot = wantBot;
  if (wasDefault || !slot.name) slot.name = defaultNameFor(slot, index);
  paint();
}

/**
 * @param {HTMLElement} button
 * @param {{name:string,isBot:boolean,diceSet:number}[]} slots
 * @param {() => void} paint
 */
function selectDiceSet(button, slots, paint) {
  const index = Number(button.dataset.slot);
  const setIndex = Number(button.dataset.set);
  const slot = slots[index];
  if (!slot || slot.diceSet === setIndex) return;
  slot.diceSet = setIndex;
  paint();
}

/**
 * @param {HTMLElement} root
 * @param {{count:number}} state
 * @param {{name:string,isBot:boolean,diceSet:number}[]} slots
 * @param {{id:string,name?:string}[]} sets
 * @param {(payload:{players:{name:string,isBot:boolean,diceSet:number}[]})=>void|Promise<void>} [onStart]
 */
async function startGame(root, state, slots, sets, onStart) {
  const button = /** @type {HTMLButtonElement|null} */ (root.querySelector('#start-btn'));
  if (!button || state.startupPending || button.disabled) return;

  const players = slots.slice(0, state.count).map((slot, index) => ({
    name: (slot.name || '').trim() || defaultNameFor(slot, index),
    isBot: !!slot.isBot,
    diceSet: slot.diceSet % sets.length,
  }));

  state.startupPending = true;
  button.disabled = true;
  button.classList.add('is-loading');
  button.setAttribute('aria-busy', 'true');

  try {
    await onStart?.({ players });
    root.classList.add('leaving');
  } catch (error) {
    state.startupPending = false;
    button.disabled = false;
    button.classList.remove('is-loading');
    button.removeAttribute('aria-busy');
    console.error('[yahtzee] game startup failed', error);
  }
}

/**
 * Render the setup screen into `root`.
 * @param {HTMLElement|null} root
 * @param {{onStart?: (payload: {players: {name:string,isBot:boolean,diceSet:number}[]}) => void | Promise<void>}} options
 */
export function renderSetup(root, { onStart } = {}) {
  if (!root) return null;

  const sets = diceSets();
  const slots = SLOT_DEFAULTS.map((slot, index) => ({
    name: defaultNameFor(slot, index),
    isBot: slot.isBot,
    diceSet: index % sets.length,
  }));
  const state = { count: 1, startupPending: false };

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
          aria-label="${escapeHtml(t('setup.playerName', { n: index + 1 }))}"
          value="${escapeHtml(slot.name)}"
        />
      </div>
      <div class="mode-row" role="group" aria-label="${escapeHtml(t('setup.playerType', { n: index + 1 }))}">
        <button type="button" class="mode-btn ${slot.isBot ? '' : 'on'}" data-slot="${index}" data-mode="human">${escapeHtml(t('setup.human'))}</button>
        <button type="button" class="mode-btn ${slot.isBot ? 'on' : ''}" data-slot="${index}" data-mode="bot">${escapeHtml(t('setup.bot'))}</button>
      </div>
      <div class="mat-row" role="group" aria-label="${escapeHtml(t('setup.diceMaterial', { n: index + 1 }))}">
        ${sets
          .map(
            (set, key) => `<button
              type="button"
              class="mat-btn ${slot.diceSet === key ? 'on' : ''}"
              data-slot="${index}"
              data-set="${key}"
              title="${escapeHtml(diceSetName(set))}"
              aria-label="${escapeHtml(diceSetName(set))}"
            ><span class="mat-dot" style="--dot:${SWATCHES[key % SWATCHES.length]}"></span></button>`,
          )
          .join('')}
        <span class="mat-name">${escapeHtml(diceSetName(sets[slot.diceSet % sets.length]))}</span>
      </div>
    </div>`;

  const paint = () => {
    root.innerHTML = `
      <div class="setup-card">
        <style>${CARD_STYLE}</style>
        <p class="setup-kicker">${escapeHtml(t('setup.kicker'))}</p>
        <h1 class="setup-title">${escapeHtml(t('setup.title'))}</h1>
        <p class="setup-sub">${escapeHtml(t('setup.sub'))}</p>

        <div class="setup-block">
          <span class="block-label">${escapeHtml(t('setup.playerCount'))}</span>
          <div class="count-row" id="player-count">
            ${[1, 2, 3, 4].map((n) => countButtonHtml(n, state.count)).join('')}
          </div>
        </div>

        <div class="setup-block">
          <span class="block-label">${escapeHtml(t('lang.label'))}</span>
          <div class="lang-row" id="lang-switch" role="group" aria-label="${escapeHtml(t('lang.label'))}">
            ${LOCALES.map(languageButtonHtml).join('')}
          </div>
        </div>

        <div class="setup-slots" id="setup-slots">
          ${slots
            .slice(0, state.count)
            .map((slot, index) => slotCard(slot, index))
            .join('')}
        </div>

        <button id="start-btn" class="btn btn-roll start-btn" type="button">${escapeHtml(t('setup.start'))}<span class="start-spinner" aria-hidden="true"></span></button>
        <p class="setup-hint">${escapeHtml(t('setup.hint'))}</p>

        <p class="setup-foot">
          <a
            id="linkedin-link"
            class="linkedin-link"
            href="${escapeHtml(t('linkedin.url'))}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="${escapeHtml(t('linkedin.aria'))}"
          ><span class="linkedin-badge" aria-hidden="true">in</span><span class="linkedin-name">${escapeHtml(t('linkedin.name'))}</span></a>
        </p>
      </div>`;
  };

  root.addEventListener('click', (event) => {
    if (state.startupPending) return;
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target || typeof target.closest !== 'function') return;

    const countBtn = target.closest('.count-btn');
    if (countBtn) {
      selectPlayerCount(countBtn, state, paint);
      return;
    }

    const langBtn = target.closest('.lang-btn');
    if (langBtn) {
      selectLanguage(langBtn, slots, paint);
      return;
    }

    const modeBtn = target.closest('.mode-btn');
    if (modeBtn) {
      selectPlayerMode(modeBtn, slots, paint);
      return;
    }

    const matBtn = target.closest('.mat-btn');
    if (matBtn) {
      selectDiceSet(matBtn, slots, paint);
      return;
    }

    if (target.closest('#start-btn')) {
      void startGame(root, state, slots, sets, onStart);
    }
  });

  root.addEventListener('input', (event) => {
    if (state.startupPending) return;
    const input = /** @type {HTMLInputElement} */ (event.target);
    if (!input) return;
    if (!input.classList.contains('slot-name')) return;
    const index = Number(input.dataset.slot);
    if (slots[index]) slots[index].name = input.value;
  });

  paint();

  return { state, slots };
}

export default renderSetup;
