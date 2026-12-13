/**
 * Scorecard table: one column per player, one row per category.
 *
 * Pure DOM rendering, no framework. Event handlers are delegated on the root
 * element once, so re-rendering the table does not lose them.
 *
 * All labels and tooltips come from the active locale at render time
 * (i18n.js `t()` for the fixed labels, i18n-help.js for the row hints), so a
 * language switch shows up on the next render (or on `refresh()`).
 */

import {
  CATEGORIES,
  scoreCategory,
  totalScore,
  upperBonus,
  upperSum,
} from '../game/rules.js';
import { getLocale, t } from '../i18n.js';
import { getHelp } from '../i18n-help.js';

const UPPER_TARGET = 63;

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
 * @param {EventTarget|null} target
 * @param {string} selector
 */
function closestElement(target, selector) {
  const element = /** @type {HTMLElement|null} */ (target);
  if (!element || typeof element.closest !== 'function') return null;
  return element.closest(selector);
}

/**
 * Localized row hints for the active locale, keyed by category id.
 * @returns {Record<string, string>}
 */
function hintsByCategory() {
  return Object.fromEntries(getHelp(getLocale()).map((entry) => [entry.id, entry.hint]));
}

/**
 * Localized category name; falls back to the rules.js name if the key is gone.
 * @param {{id: string, name: string}} cat
 * @returns {string}
 */
function catName(cat) {
  const key = `cat.${cat.id}`;
  const label = t(key);
  return label === key ? cat.name : label;
}

export class Scoreboard {
  /**
   * @param {HTMLElement|null} root
   * @param {{onPick?: (playerIndex:number, catId:string)=>void, onHover?: (catId:string|null)=>void}} callbacks
   */
  constructor(root, { onPick, onHover, onInfo } = {}) {
    this.root = root || null;
    this.onPick = onPick;
    this.onHover = onHover;
    this.onInfo = onInfo;
    this.lastRow = null;
    this.lastState = null;

    if (this.root) {
      this.root.addEventListener('click', (event) => {
        // "?" next to a row name — explain the combination, never score it
        const info = closestElement(event.target, 'button.cat-info');
        if (info) {
          event.preventDefault();
          event.stopPropagation();
          this.onInfo?.(info.dataset.cat);
          return;
        }

        const cell = closestElement(event.target, 'td[data-cat][data-player]');
        if (!cell?.classList.contains('potential')) return;
        event.preventDefault();
        this.onPick?.(Number(cell.dataset.player), cell.dataset.cat);
      });

      this.root.addEventListener('mouseover', (event) => {
        const row = closestElement(event.target, 'tr[data-cat]');
        const cat = row ? row.dataset.cat : null;
        if (cat === this.lastRow) return;
        this.lastRow = cat;
        this.onHover?.(cat || null);
      });

      this.root.addEventListener('mouseleave', () => {
        if (this.lastRow === null) return;
        this.lastRow = null;
        this.onHover?.(null);
      });

      // The language selector may live outside this module: re-render in the
      // new locale on request instead of waiting for the next game render.
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('yahtzee:localechange', () => this.refresh());
      }
    }
  }

  /** Re-render the last state (e.g. after a language switch). */
  refresh() {
    if (this.lastState) this.render(this.lastState);
  }

  /**
   * @param {{players?: any[], currentIndex?: number, dice?: number[]|null, interactive?: boolean}} state
   */
  render(state = {}) {
    if (!this.root) return;
    this.lastState = state;

    const players = Array.isArray(state.players) ? state.players : [];
    const current = Number.isInteger(state.currentIndex) ? state.currentIndex : -1;
    const dice = Array.isArray(state.dice) && state.dice.length === 5 ? state.dice : null;
    const interactive = state.interactive !== false;

    if (players.length === 0) {
      this.root.innerHTML = '';
      return;
    }

    const hints = hintsByCategory();

    const head = players
      .map((player, index) => {
        const active = index === current;
        return `<th class="pl ${active ? 'active-col' : ''}" data-player="${index}">
          <span class="pl-name">${escapeHtml(player.name)}</span>
          <span class="pl-total">${totalScore(player.card)}</span>
        </th>`;
      })
      .join('');

    const cell = (player, index, catId) => {
      const active = index === current;
      const value = player.card ? player.card[catId] : null;
      const classes = ['val'];
      if (active) classes.push('active-col');

      if (value !== null && value !== undefined) {
        classes.push('recorded');
        if (value === 0) classes.push('zero');
        return `<td class="${classes.join(' ')}" data-player="${index}" data-cat="${catId}">${value}</td>`;
      }

      if (dice && active && interactive) {
        const potential = scoreCategory(catId, dice);
        classes.push('potential');
        if (potential === 0) classes.push('zero');
        return `<td class="${classes.join(' ')}" data-player="${index}" data-cat="${catId}">${potential}</td>`;
      }

      classes.push('empty');
      return `<td class="${classes.join(' ')}" data-player="${index}" data-cat="${catId}">·</td>`;
    };

    const categoryRow = (cat) => {
      const name = catName(cat);
      const hint = hints[cat.id] || '';
      return `<tr class="cat-row ${cat.section}" data-cat="${cat.id}" data-section="${cat.section}" title="${escapeHtml(hint)}">
        <th class="cat-name" scope="row">
          <button class="cat-info" type="button" data-cat="${cat.id}" aria-label="${escapeHtml(
            t('scoreboard.infoAria', { name }),
          )}" title="${escapeHtml(hint)}">?</button>
          <span class="cat-label">${escapeHtml(name)}</span>
        </th>
        ${players.map((player, index) => cell(player, index, cat.id)).join('')}
      </tr>`;
    };

    const upper = CATEGORIES.filter((cat) => cat.section === 'upper');
    const lower = CATEGORIES.filter((cat) => cat.section === 'lower');

    const subtotalRow = `<tr class="sub-row">
      <th class="cat-name" scope="row">${escapeHtml(t('scoreboard.upperSum'))}</th>
      ${players
        .map((player, index) => {
          const active = index === current;
          return `<td class="val sum ${active ? 'active-col' : ''}" data-player="${index}">${upperSum(player.card)}</td>`;
        })
        .join('')}
    </tr>`;

    const bonusRow = `<tr class="bonus-row">
      <th class="cat-name" scope="row">${escapeHtml(t('scoreboard.bonus'))} <span class="bonus-hint">+35</span></th>
      ${players
        .map((player, index) => {
          const active = index === current;
          const sum = upperSum(player.card);
          const bonus = upperBonus(player.card);
          const progress = Math.min(sum, UPPER_TARGET);
          const pct = Math.round((progress / UPPER_TARGET) * 100);
          const done = bonus > 0;
          return `<td class="val bonus ${active ? 'active-col' : ''} ${done ? 'earned' : ''}" data-player="${index}" title="${escapeHtml(
            t('scoreboard.upperProgress', { sum, target: UPPER_TARGET }),
          )}">
            <span class="bonus-value">${done ? '+35' : ''}</span>
            <span class="bonus-progress"><span class="bonus-bar" style="--pct:${pct}%"></span><span class="bonus-num">${progress}/${UPPER_TARGET}</span></span>
          </td>`;
        })
        .join('')}
    </tr>`;

    const totalRow = `<tr class="total-row">
      <th class="cat-name" scope="row">${escapeHtml(t('scoreboard.total'))}</th>
      ${players
        .map((player, index) => {
          const active = index === current;
          return `<td class="val total ${active ? 'active-col' : ''}" data-player="${index}">${totalScore(player.card)}</td>`;
        })
        .join('')}
    </tr>`;

    const sectionHeading = (title) =>
      `<tr class="section-row"><th class="section-name" colspan="${players.length + 1}">${escapeHtml(
        title,
      )}</th></tr>`;

    this.root.innerHTML = `<div class="sb-scroll">
      <table class="sb-table">
        <thead>
          <tr>
            <th class="cat-head" scope="col">${escapeHtml(t('scoreboard.category'))}</th>
            ${head}
          </tr>
        </thead>
        <tbody>
          ${sectionHeading(t('scoreboard.upperSection'))}
          ${upper.map(categoryRow).join('')}
          ${subtotalRow}
          ${bonusRow}
          ${sectionHeading(t('scoreboard.lowerSection'))}
          ${lower.map(categoryRow).join('')}
          ${totalRow}
        </tbody>
      </table>
    </div>`;
  }
}

export default Scoreboard;
