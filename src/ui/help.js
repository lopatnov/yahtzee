/**
 * «Что такое сет, каре, фулл-хаус…» — the scorecard must explain itself.
 *
 * Every combination is described in one short sentence, with the points it
 * brings and a concrete example of five dice, where the dice that form the
 * combination are highlighted.
 *
 * The panel is plain DOM, built once and toggled with classes.
 */

/** All 13 categories in scorecard order, with a plain-language explanation. */
export const HELP = [
  {
    id: 'ones',
    name: 'Единицы',
    points: 'Сумма кубиков с единицей',
    hint: 'Считай только кубики, где выпало 1. Остальные кубики не дают очков.',
    example: [1, 1, 1, 3, 6],
    hl: [0, 1, 2],
  },
  {
    id: 'twos',
    name: 'Двойки',
    points: 'Сумма кубиков с двойкой',
    hint: 'Считай только кубики, где выпало 2.',
    example: [2, 2, 4, 5, 6],
    hl: [0, 1],
  },
  {
    id: 'threes',
    name: 'Тройки',
    points: 'Сумма кубиков с тройкой',
    hint: 'Считай только кубики, где выпало 3.',
    example: [3, 3, 3, 1, 5],
    hl: [0, 1, 2],
  },
  {
    id: 'fours',
    name: 'Четвёрки',
    points: 'Сумма кубиков с четвёркой',
    hint: 'Считай только кубики, где выпало 4.',
    example: [4, 4, 1, 2, 6],
    hl: [0, 1],
  },
  {
    id: 'fives',
    name: 'Пятёрки',
    points: 'Сумма кубиков с пятёркой',
    hint: 'Считай только кубики, где выпало 5.',
    example: [5, 5, 5, 2, 3],
    hl: [0, 1, 2],
  },
  {
    id: 'sixes',
    name: 'Шестёрки',
    points: 'Сумма кубиков с шестёркой',
    hint: 'Считай только кубики, где выпало 6.',
    example: [6, 6, 1, 3, 4],
    hl: [0, 1],
  },
  {
    id: 'threeKind',
    name: 'Сет',
    points: 'Сумма всех пяти кубиков',
    hint: 'Нужно хотя бы три одинаковых кубика. Очки — сумма всех пяти кубиков, а не только тройки.',
    example: [4, 4, 4, 2, 1],
    hl: [0, 1, 2],
  },
  {
    id: 'fourKind',
    name: 'Каре',
    points: 'Сумма всех пяти кубиков',
    hint: 'Нужно хотя бы четыре одинаковых кубика. Очки — сумма всех пяти.',
    example: [5, 5, 5, 5, 2],
    hl: [0, 1, 2, 3],
  },
  {
    id: 'fullHouse',
    name: 'Фулл-хаус',
    points: 'Всегда 25 очков',
    hint: 'Три кубика одного числа и два — другого. Сумма не важна, всегда ровно 25.',
    example: [3, 3, 3, 6, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'smallStraight',
    name: 'Малый стрит',
    points: 'Всегда 30 очков',
    hint: 'Четыре кубика подряд: 1-2-3-4, 2-3-4-5 или 3-4-5-6. Пятый любой.',
    example: [1, 2, 3, 4, 6],
    hl: [0, 1, 2, 3],
  },
  {
    id: 'largeStraight',
    name: 'Большой стрит',
    points: 'Всегда 40 очков',
    hint: 'Пять кубиков подряд: 1-2-3-4-5 или 2-3-4-5-6.',
    example: [2, 3, 4, 5, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'yahtzee',
    name: 'Яцзы (покер)',
    points: 'Всегда 50 очков',
    hint: 'Все пять кубиков одинаковые. Самая редкая и самая дорогая комбинация.',
    example: [6, 6, 6, 6, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'chance',
    name: 'Шанс',
    points: 'Сумма всех пяти кубиков',
    hint: 'Просто сумма всех кубиков без всяких условий. Запасной вариант, когда ничего не сложилось.',
    example: [6, 5, 4, 3, 2],
    hl: [0, 1, 2, 3, 4],
  },
];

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

function itemHtml(entry) {
  return `<li class="help-item" id="help-cat-${entry.id}" data-cat="${entry.id}">
    <div class="help-item-head">
      <span class="help-name">${entry.name}</span>
      <span class="help-points">${entry.points}</span>
    </div>
    ${renderDiceRow(entry.example, entry.hl)}
    <p class="help-hint">${entry.hint}</p>
  </li>`;
}

let panelEl = null;
let listEl = null;
let lastFocused = null;

/** Build the panel markup inside `panel` and wire its buttons. */
export function initHelp({ panel, button, close } = {}) {
  if (!panel) return null;
  panelEl = panel;

  panel.innerHTML = `<div class="help-card" role="document">
    <header class="help-head">
      <div>
        <h2 id="help-title">Комбинации</h2>
        <p class="help-lead">Каждая строка таблицы очков — одна комбинация. Здесь видно, что она значит и сколько приносит.</p>
      </div>
      <button id="help-close" class="btn btn-ghost help-close" type="button" aria-label="Закрыть">×</button>
    </header>
    <ul class="help-list" id="help-list">
      ${HELP.map(itemHtml).join('')}
    </ul>
    <footer class="help-foot">
      <strong>Верхняя секция:</strong> если сумма шести верхних строк 63 и больше, сверху добавляется бонус <b>+35</b>.
      Каждая комбинация записывается один раз за игру — всего 13 раундов.
      Если комбинация не сложилась, её всё равно придётся записать: тогда в неё идут 0 очков.
    </footer>
  </div>`;

  listEl = panel.querySelector('#help-list');
  const closeBtn = close || panel.querySelector('#help-close');

  closeBtn?.addEventListener('click', () => closeHelp());
  panel.addEventListener('click', (event) => {
    if (event.target === panel) closeHelp();
  });
  button?.addEventListener('click', () => toggleHelp());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) closeHelp();
  });

  return panelEl;
}

export function isOpen() {
  return !!panelEl && !panelEl.classList.contains('hidden');
}

export function openHelp(catId) {
  if (!panelEl) return;
  lastFocused = typeof document !== 'undefined' ? document.activeElement : null;
  panelEl.classList.remove('hidden');
  panelEl.setAttribute('aria-hidden', 'false');
  document.body.classList.add('help-open');
  if (catId && listEl) {
    const item = listEl.querySelector(`#help-cat-${catId}`);
    if (item) {
      item.scrollIntoView({ block: 'center', behavior: 'smooth' });
      item.classList.remove('flash');
      // restart the highlight animation
      void item.offsetWidth;
      item.classList.add('flash');
    }
  }
  panelEl.querySelector('.help-close')?.focus();
}

export function closeHelp() {
  if (!panelEl) return;
  panelEl.classList.add('hidden');
  panelEl.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('help-open');
  if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  lastFocused = null;
}

export function toggleHelp(catId) {
  if (isOpen() && !catId) closeHelp();
  else openHelp(catId);
}

export default HELP;
