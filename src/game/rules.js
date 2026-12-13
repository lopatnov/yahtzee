/**
 * Pure game rules for classic Yahtzee (5 dice, 13 categories, up to 3 rolls).
 *
 * No DOM, no three, no side effects — safe to unit test under node/vitest.
 *
 * Public API (see CONTRACT):
 *   CATEGORIES, scoreCategory, scoreAll, usedDiceIndices, emptyCard,
 *   upperSum, upperBonus, totalScore, isCardComplete, chooseHold, chooseCategory
 */

/** Upper bonus threshold and value. */
const UPPER_BONUS_TARGET = 63;
const UPPER_BONUS_VALUE = 35;

/**
 * The 13 categories, in scorecard order.
 * @type {{id: string, name: string, section: 'upper'|'lower'}[]}
 */
export const CATEGORIES = [
  { id: 'ones', name: 'Единицы', section: 'upper' },
  { id: 'twos', name: 'Двойки', section: 'upper' },
  { id: 'threes', name: 'Тройки', section: 'upper' },
  { id: 'fours', name: 'Четвёрки', section: 'upper' },
  { id: 'fives', name: 'Пятёрки', section: 'upper' },
  { id: 'sixes', name: 'Шестёрки', section: 'upper' },
  { id: 'threeKind', name: 'Сет', section: 'lower' },
  { id: 'fourKind', name: 'Каре', section: 'lower' },
  { id: 'fullHouse', name: 'Фулл-хаус', section: 'lower' },
  { id: 'smallStraight', name: 'Малый стрит', section: 'lower' },
  { id: 'largeStraight', name: 'Большой стрит', section: 'lower' },
  { id: 'yahtzee', name: 'Яцзы', section: 'lower' },
  { id: 'chance', name: 'Шанс', section: 'lower' },
];

/** All 13 ids in scorecard order. */
const IDS = CATEGORIES.map((c) => c.id);

/** Upper ids → face value. */
const UPPER_FACE = {
  ones: 1,
  twos: 2,
  threes: 3,
  fours: 4,
  fives: 5,
  sixes: 6,
};

/** The small-straight runs, checked in this order (for highlight stability). */
const SMALL_RUNS = [
  [1, 2, 3, 4],
  [2, 3, 4, 5],
  [3, 4, 5, 6],
];

/** The large-straight runs. */
const LARGE_RUNS = [
  [1, 2, 3, 4, 5],
  [2, 3, 4, 5, 6],
];

/** Fallback order when nothing scores: burn the least valuable category first. */
const DUMP_ORDER = [
  'ones',
  'twos',
  'threes',
  'fours',
  'fives',
  'sixes',
  'yahtzee',
  'largeStraight',
  'fullHouse',
  'smallStraight',
  'fourKind',
  'threeKind',
  'chance',
];

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

/** @param {number[]} dice */
function sortedDice(dice) {
  return dice.slice().sort((a, b) => a - b);
}

/**
 * Count occurrences per face: { 1: n, ..., 6: n }.
 * @param {number[]} dice
 * @returns {Record<number, number>}
 */
function faceCounts(dice) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (const d of dice) {
    if (counts[d] !== undefined) counts[d] += 1;
  }
  return counts;
}

/** @param {number[]} dice */
function diceSum(dice) {
  return dice.reduce((acc, d) => acc + d, 0);
}

/**
 * Highest face that appears at least `min` times (or 0).
 * @param {number[]} dice
 * @param {number} min
 */
function repeatedFace(dice, min) {
  const counts = faceCounts(dice);
  for (let face = 6; face >= 1; face -= 1) {
    if (counts[face] >= min) return face;
  }
  return 0;
}

/**
 * Indices of the first occurrence of each value of a run, in run order.
 * @param {number[]} dice
 * @param {number[]} run sorted ascending faces
 * @returns {number[]}
 */
function runIndices(dice, run) {
  const used = new Set();
  const out = [];
  for (const value of run) {
    const idx = dice.findIndex((d, i) => d === value && !used.has(i));
    if (idx === -1) return [];
    used.add(idx);
    out.push(idx);
  }
  return out;
}

/**
 * Longest run of distinct consecutive faces present in the dice.
 * @param {number[]} dice
 * @returns {number[]} the values of that run, ascending
 */
function longestRun(dice) {
  const present = new Set(dice);
  let best = [];
  for (let start = 1; start <= 6; start += 1) {
    const run = [];
    for (let v = start; v <= 6; v += 1) {
      if (!present.has(v)) break;
      run.push(v);
    }
    if (run.length > best.length) best = run;
  }
  return best;
}

/** @param {Record<string, number|null>} card */
function openIds(card) {
  return IDS.filter((id) => card?.[id] === null || card?.[id] === undefined);
}

/* ------------------------------------------------------------------ */
/* scoring                                                             */
/* ------------------------------------------------------------------ */

function isFullHouse(counts) {
  const values = Object.values(counts).filter((n) => n > 0).sort((a, b) => a - b);
  return values.length === 2 && values[0] === 2 && values[1] === 3;
}

function hasRun(dice, runs) {
  const present = new Set(dice);
  return runs.some((run) => run.every((value) => present.has(value)));
}

/**
 * Score for one category given five dice. Never throws; defensive on shape.
 * @param {string} id
 * @param {number[]} dice
 * @returns {number}
 */
export function scoreCategory(id, dice) {
  if (!Array.isArray(dice) || dice.length === 0) return 0;
  const counts = faceCounts(dice);
  const sum = diceSum(dice);

  if (UPPER_FACE[id]) {
    return counts[UPPER_FACE[id]] * UPPER_FACE[id];
  }

  switch (id) {
    case 'threeKind':
      return repeatedFace(dice, 3) ? sum : 0;
    case 'fourKind':
      return repeatedFace(dice, 4) ? sum : 0;
    case 'fullHouse':
      // Exactly a 3+2 split; five of a kind does NOT count.
      return isFullHouse(counts) ? 25 : 0;
    case 'smallStraight':
      return hasRun(dice, SMALL_RUNS) ? 30 : 0;
    case 'largeStraight':
      return hasRun(dice, LARGE_RUNS) ? 40 : 0;
    case 'yahtzee':
      return repeatedFace(dice, 5) ? 50 : 0;
    case 'chance':
      return sum;
    default:
      return 0;
  }
}

/**
 * Score for every category.
 * @param {number[]} dice
 * @returns {Record<string, number>}
 */
export function scoreAll(dice) {
  const out = {};
  for (const id of IDS) out[id] = scoreCategory(id, dice);
  return out;
}

/**
 * Indices (0..4) of the dice that form the combination, for row highlighting.
 * @param {string} id
 * @param {number[]} dice
 * @returns {number[]}
 */
export function usedDiceIndices(id, dice) {
  if (!Array.isArray(dice) || dice.length === 0) return [];

  if (UPPER_FACE[id]) {
    return indicesOfFace(dice, UPPER_FACE[id]);
  }

  switch (id) {
    case 'threeKind':
    case 'fourKind':
      return indicesOfRepeatedFace(dice, id === 'threeKind' ? 3 : 4);
    case 'fullHouse':
      return scoreCategory('fullHouse', dice) ? allDiceIndices(dice) : [];
    case 'smallStraight':
      return indicesForSmallStraight(dice);
    case 'largeStraight':
    case 'yahtzee': {
      return scoreCategory(id, dice) ? allDiceIndices(dice) : [];
    }
    case 'chance':
      return allDiceIndices(dice);
    default:
      return [];
  }
}

function indicesOfFace(dice, face) {
  const indices = [];
  dice.forEach((value, index) => {
    if (value === face) indices.push(index);
  });
  return indices;
}

function indicesOfRepeatedFace(dice, need) {
  const face = repeatedFace(dice, need);
  return face ? indicesOfFace(dice, face) : [];
}

function allDiceIndices(dice) {
  return dice.map((_, index) => index);
}

function indicesForSmallStraight(dice) {
  for (const run of SMALL_RUNS) {
    const indices = runIndices(dice, run);
    if (indices.length === 4) return indices;
  }
  return [];
}

/* ------------------------------------------------------------------ */
/* scorecard                                                           */
/* ------------------------------------------------------------------ */

/**
 * A fresh card: all 13 categories empty (null).
 * @returns {Record<string, number|null>}
 */
export function emptyCard() {
  const card = {};
  for (const id of IDS) card[id] = null;
  return card;
}

/**
 * Sum of the filled upper categories.
 * @param {Record<string, number|null>} card
 * @returns {number}
 */
export function upperSum(card) {
  let sum = 0;
  for (const id of Object.keys(UPPER_FACE)) {
    const v = card?.[id];
    if (typeof v === 'number') sum += v;
  }
  return sum;
}

/**
 * 35 when the upper section reaches 63, else 0.
 * @param {Record<string, number|null>} card
 * @returns {number}
 */
export function upperBonus(card) {
  return upperSum(card) >= UPPER_BONUS_TARGET ? UPPER_BONUS_VALUE : 0;
}

/**
 * Total of the card: every filled category plus the upper bonus.
 * @param {Record<string, number|null>} card
 * @returns {number}
 */
export function totalScore(card) {
  let sum = 0;
  for (const id of IDS) {
    const v = card?.[id];
    if (typeof v === 'number') sum += v;
  }
  return sum + upperBonus(card);
}

/**
 * True when all 13 categories are filled.
 * @param {Record<string, number|null>} card
 * @returns {boolean}
 */
export function isCardComplete(card) {
  if (!card) return false;
  return IDS.every((id) => typeof card[id] === 'number');
}

/* ------------------------------------------------------------------ */
/* AI                                                                  */
/* ------------------------------------------------------------------ */

function hasMaximumOpenCategory(dice, open) {
  const maximums = { yahtzee: 50, largeStraight: 40, fullHouse: 25 };
  return Object.entries(maximums).some(
    ([id, maximum]) => open.has(id) && scoreCategory(id, dice) === maximum,
  );
}

function chooseStraightHold(dice, straightOpen, minLength, exactLength = false) {
  if (!straightOpen) return null;
  const run = longestRun(dice);
  if (exactLength ? run.length !== minLength : run.length < minLength) return null;
  const indices = runIndices(dice, run);
  if (indices.length < minLength) return null;

  const hold = new Array(dice.length).fill(false);
  for (const index of indices.slice(0, minLength)) hold[index] = true;
  return hold;
}

function bestRepeatedFace(dice, has) {
  const counts = faceCounts(dice);
  let bestFace = 0;
  let bestScore = -1;
  for (let face = 6; face >= 1; face -= 1) {
    const count = counts[face];
    if (!count) continue;
    const upperId = Object.keys(UPPER_FACE).find((id) => UPPER_FACE[id] === face);
    const value = count + (has(upperId) ? 0.5 : 0) + face * 0.01;
    if (value > bestScore) {
      bestScore = value;
      bestFace = face;
    }
  }
  return { face: bestFace, counts };
}

/**
 * Which dice the bot keeps before the next reroll.
 * @param {number[]} dice
 * @param {Record<string, number|null>} card
 * @param {number} rollsLeft rolls remaining *after* the current state
 * @returns {boolean[]} per-die hold flags
 */
export function chooseHold(dice, card, rollsLeft) {
  const n = Array.isArray(dice) ? dice.length : 0;
  const hold = new Array(n).fill(false);
  if (n === 0) return hold;
  if (rollsLeft <= 0) return new Array(n).fill(true);

  const open = new Set(openIds(card));
  const has = (id) => open.has(id);

  // Already at the maximum of a still-open category → stop rolling.
  if (hasMaximumOpenCategory(dice, open)) return new Array(n).fill(true);

  const straightOpen = has('smallStraight') || has('largeStraight');

  // Chasing straights: keep the longest consecutive run of distinct faces.
  const straightHold = chooseStraightHold(dice, straightOpen, 4);
  if (straightHold) return straightHold;

  // Otherwise keep the most repeated face (prefer an open upper category,
  // then a higher face on ties).
  const { face: bestFace, counts } = bestRepeatedFace(dice, has);

  if (bestFace && counts[bestFace] >= 2) {
    return hold.map((_, index) => dice[index] === bestFace);
  }

  // A three-card straight still has some value when straights are open.
  const shortStraightHold = chooseStraightHold(dice, straightOpen, 3, true);
  if (shortStraightHold) return shortStraightHold;

  // Nothing worth keeping: hold the single best die for an open upper row,
  // otherwise reroll everything.
  if (bestFace) {
    const upperId = Object.keys(UPPER_FACE).find((k) => UPPER_FACE[k] === bestFace);
    if (has(upperId)) {
      const i = dice.indexOf(bestFace);
      if (i >= 0) hold[i] = true;
      return hold;
    }
  }

  // Nothing worth keeping: reroll everything.
  return hold;
}

const LOWER_CATEGORY_VALUES = {
  threeKind: (score) => (score > 0 ? score : -1),
  fourKind: (score) => (score > 0 ? score : -1),
  fullHouse: (score) => (score > 0 ? 25 : -4),
  smallStraight: (score) => (score > 0 ? 30 : -2),
  largeStraight: (score) => (score > 0 ? 40 : -10),
  yahtzee: (score) => (score > 0 ? 50 : -25),
  chance: (score) => score * 0.8,
};

/**
 * Weighted desirability of taking `id` with `dice`.
 * @param {string} id
 * @param {number[]} dice
 * @param {Record<string, number|null>} card
 * @returns {number}
 */
function categoryValue(id, dice, card) {
  const score = scoreCategory(id, dice);

  if (UPPER_FACE[id]) {
    const face = UPPER_FACE[id];
    let value = score;
    // An upper row that pulls its weight toward the +35 bonus is worth more.
    if (upperBonus(card) === 0 && score >= 3 * face) value += 3;
    return value;
  }
  // Chance is the universal dump — keep it in reserve a little longer.
  return Object.prototype.hasOwnProperty.call(LOWER_CATEGORY_VALUES, id)
    ? LOWER_CATEGORY_VALUES[id](score)
    : score;
}

/**
 * Which open category the bot writes the current dice into.
 * @param {number[]} dice
 * @param {Record<string, number|null>} card
 * @returns {string|null} always an open id (null only for a full card)
 */
export function chooseCategory(dice, card) {
  const open = openIds(card);
  if (open.length === 0) return null;

  const anyScore = open.some((id) => scoreCategory(id, dice) > 0);
  if (!anyScore) {
    for (const id of DUMP_ORDER) {
      if (open.includes(id)) return id;
    }
    return open[0];
  }

  let bestId = open[0];
  let bestValue = -Infinity;
  let bestScore = -Infinity;
  for (const id of open) {
    const value = categoryValue(id, dice, card);
    const score = scoreCategory(id, dice);
    if (value > bestValue + 1e-9 || (Math.abs(value - bestValue) < 1e-9 && score > bestScore)) {
      bestValue = value;
      bestScore = score;
      bestId = id;
    }
  }
  return bestId;
}
