/**
 * «Что такое сет, каре, фулл-хаус…» — the scorecard must explain itself.
 *
 * Every combination is described in one short sentence, with the points it
 * brings and a concrete example of five dice, where the dice that form the
 * combination are highlighted.
 *
 * All texts come from the active locale: the entries from i18n-help.js
 * (getHelp(getLocale())), the panel chrome from i18n.js (t()). The markup is
 * rebuilt at openHelp() time, so switching the language and reopening the
 * panel shows the new language; the listeners are wired only once.
 */

import { getLocale, t } from '../i18n.js';
import { HELP_BY_LOCALE, getHelp } from '../i18n-help.js';

/**
 * Base (English) help entries, kept for backwards compatibility.
 * The panel itself always renders from getHelp(getLocale()).
 */
export const HELP = HELP_BY_LOCALE.en;

/** Pip coordinates inside a 0..100 square, per face value. */
const PIPS = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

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

/**
 * One small die face as inline SVG.
 * @param {number} value 1..6
 * @param {boolean} highlight
 */
export function diceFace(value, highlight = false) {
  const pips = PIPS[value] || PIPS[1];
  const dots = pips
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5" fill="currentColor" />`)
    .join('');
  return `<svg class="die-face ${highlight ? 'hl' : ''}" viewBox="0 0 100 100" role="img" aria-label="${value}">
    <rect x="3" y="3" width="94" height="94" rx="18" fill="rgba(244,231,200,0.94)" />
    <rect x="3" y="3" width="94" height="94" rx="18" fill="none" stroke="rgba(120,92,50,0.45)" stroke-width="2" />
    <g style="color:#4a3518">${dots}</g>
  </svg>`;
}

/**
 * A row of five dice, highlighting the ones that make the combination.
 * @param {number[]} values
 * @param {number[]} [hl]
 */
export function renderDiceRow(values, hl = []) {
  const set = new Set(hl);
  return `<div class="help-dice">${values
    .map((value, index) => diceFace(value, set.has(index)))
    .join('')}</div>`;
}

/** @param {{id:string,name:string,points:string,hint:string,example:number[],hl:number[]}} entry */
function itemHtml(entry) {
  return `<li class="help-item" id="help-cat-${escapeHtml(entry.id)}" data-cat="${escapeHtml(entry.id)}">
    <div class="help-item-head">
      <span class="help-name">${escapeHtml(entry.name)}</span>
      <span class="help-points">${escapeHtml(entry.points)}</span>
    </div>
    ${renderDiceRow(entry.example, entry.hl)}
    <p class="help-hint">${escapeHtml(entry.hint)}</p>
  </li>`;
}

/**
 * The bonus sentence, with the localized "+35" wrapped in <b> so it keeps the
 * gold accent it had before the texts moved into the dictionary.
 * @returns {string}
 */
function bonusHtml() {
  return escapeHtml(t('help.foot.bonus')).replace('+35', '<b>+35</b>');
}

/** Full panel markup for the active locale. */
function panelHtml() {
  const entries = getHelp(getLocale());
  return `<div class="help-card" role="document">
    <header class="help-head">
      <div>
        <h2 id="help-title">${escapeHtml(t('help.title'))}</h2>
        <p class="help-lead">${escapeHtml(t('help.lead'))}</p>
      </div>
      <button id="help-close" class="btn btn-ghost help-close" type="button" aria-label="${escapeHtml(
        t('help.close'),
      )}">×</button>
    </header>
    <ul class="help-list" id="help-list">
      ${entries.map(itemHtml).join('')}
    </ul>
    <footer class="help-foot">
      <strong>${escapeHtml(t('help.foot.upperLabel'))}</strong> ${bonusHtml()}
      ${escapeHtml(t('help.foot.rounds'))}
      ${escapeHtml(t('help.foot.zero'))}
    </footer>
  </div>`;
}

let panelEl = null;
let listEl = null;
let buttonEl = null;
let closeEl = null;
let lastFocused = null;

/** @returns {HTMLDialogElement|null} */
function nativeDialog() {
  if (panelEl?.tagName !== 'DIALOG') return null;
  const dialog = /** @type {HTMLDialogElement} */ (panelEl);
  return typeof dialog.showModal === 'function' && typeof dialog.close === 'function'
    ? dialog
    : null;
}

/** Render the panel for the active locale; `listEl` is refreshed with it. */
function build() {
  if (!panelEl) return;
  panelEl.setAttribute('aria-label', t('help.title'));
  panelEl.innerHTML = panelHtml();
  listEl = panelEl.querySelector('#help-list');
}

/** Build the panel markup inside `panel` and wire its buttons (once). */
export function initHelp({ panel, button, close } = {}) {
  if (!panel) return null;
  panelEl = panel;
  buttonEl = button || null;

  build();
  closeEl = close || panel.querySelector('#help-close');

  // Delegated, so rebuilding the markup on open keeps the handlers working.
  panel.addEventListener('click', (event) => {
    const target = /** @type {HTMLElement|null} */ (event.target);
    if (target?.closest?.('#help-close')) {
      event.preventDefault();
      closeHelp();
      return;
    }
    if (event.target === panel) closeHelp();
  });

  if (buttonEl) {
    buttonEl.addEventListener('click', () => toggleHelp());
  }

  const dialog = nativeDialog();
  if (dialog) {
    panel.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeHelp();
    });
  } else if (typeof document !== 'undefined' && document) {
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) closeHelp();
    });
  }

  return panelEl;
}

export function isOpen() {
  if (!panelEl) return false;
  const dialog = nativeDialog();
  if (dialog) return dialog.open;
  return !panelEl.classList.contains('hidden');
}

export function openHelp(catId) {
  if (!panelEl) return;
  // Rebuild first: the texts must match the locale active right now.
  build();
  closeEl = panelEl.querySelector('#help-close');

  const dialog = nativeDialog();
  const wasOpen = dialog ? dialog.open : isOpen();
  if (!wasOpen) lastFocused = typeof document !== 'undefined' ? document.activeElement : null;
  panelEl.classList.remove('hidden');
  panelEl.setAttribute('aria-hidden', 'false');
  document.body.classList.add('help-open');
  if (dialog && !dialog.open) dialog.showModal();
  if (catId && listEl) {
    const item = listEl.querySelector(`#help-cat-${catId}`);
    if (item) {
      item.scrollIntoView({ block: 'center', behavior: 'smooth' });
      item.classList.remove('flash');
      // Reading offsetWidth flushes layout so the flash animation restarts.
      item.classList.toggle('flash', item.offsetWidth >= 0);
    }
  }
  closeEl?.focus();
}

export function closeHelp() {
  if (!panelEl) return;
  const dialog = nativeDialog();
  if (dialog?.open) dialog.close();
  panelEl.classList.add('hidden');
  panelEl.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('help-open');
  const back = lastFocused;
  lastFocused = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
}

export function toggleHelp(catId) {
  if (isOpen() && !catId) closeHelp();
  else openHelp(catId);
}

export default HELP;
