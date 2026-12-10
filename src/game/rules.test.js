import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  chooseCategory,
  chooseHold,
  emptyCard,
  isCardComplete,
  scoreAll,
  scoreCategory,
  totalScore,
  upperBonus,
  upperSum,
  usedDiceIndices,
} from './rules.js';

/** Deterministic PRNG so the fuzz tests are reproducible. */
function makeRandom(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const randomDice = (rand) => Array.from({ length: 5 }, () => 1 + Math.floor(rand() * 6));

describe('CATEGORIES', () => {
  it('lists the 13 classic categories in scorecard order', () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual([
      'ones',
      'twos',
      'threes',
      'fours',
      'fives',
      'sixes',
      'threeKind',
      'fourKind',
      'fullHouse',
      'smallStraight',
      'largeStraight',
      'yahtzee',
      'chance',
    ]);
  });

  it('has Russian names and splits upper/lower', () => {
    expect(CATEGORIES.map((c) => c.name)).toEqual([
      'Единицы',
      'Двойки',
      'Тройки',
      'Четвёрки',
      'Пятёрки',
      'Шестёрки',
      'Сет',
      'Каре',
      'Фулл-хаус',
      'Малый стрит',
      'Большой стрит',
      'Яцзы',
      'Шанс',
    ]);
    expect(CATEGORIES.filter((c) => c.section === 'upper')).toHaveLength(6);
    expect(CATEGORIES.filter((c) => c.section === 'lower')).toHaveLength(7);
  });
});

describe('scoreCategory — upper section', () => {
  it('ones', () => {
    expect(scoreCategory('ones', [1, 1, 2, 3, 4])).toBe(2);
    expect(scoreCategory('ones', [2, 3, 4, 5, 6])).toBe(0);
  });

  it('twos', () => {
    expect(scoreCategory('twos', [2, 2, 2, 1, 3])).toBe(6);
    expect(scoreCategory('twos', [1, 1, 3, 4, 5])).toBe(0);
  });

  it('threes', () => {
    expect(scoreCategory('threes', [3, 3, 1, 2, 4])).toBe(6);
    expect(scoreCategory('threes', [1, 2, 4, 5, 6])).toBe(0);
  });

  it('fours', () => {
    expect(scoreCategory('fours', [4, 4, 4, 4, 1])).toBe(16);
    expect(scoreCategory('fours', [6, 6, 6, 6, 6])).toBe(0);
  });

  it('fives', () => {
    expect(scoreCategory('fives', [5, 5, 5, 1, 2])).toBe(15);
    expect(scoreCategory('fives', [1, 2, 3, 4, 6])).toBe(0);
  });

  it('sixes', () => {
    expect(scoreCategory('sixes', [6, 6, 1, 2, 3])).toBe(12);
    expect(scoreCategory('sixes', [5, 5, 5, 5, 5])).toBe(0);
  });
});

describe('scoreCategory — lower section', () => {
  it('threeKind scores the sum of all dice', () => {
    expect(scoreCategory('threeKind', [6, 6, 6, 2, 1])).toBe(21);
    expect(scoreCategory('threeKind', [4, 4, 4, 4, 1])).toBe(17);
    expect(scoreCategory('threeKind', [6, 6, 2, 1, 3])).toBe(0);
  });

  it('fourKind needs four equal dice', () => {
    expect(scoreCategory('fourKind', [4, 4, 4, 4, 2])).toBe(18);
    expect(scoreCategory('fourKind', [5, 5, 5, 5, 5])).toBe(25);
    expect(scoreCategory('fourKind', [4, 4, 4, 2, 2])).toBe(0);
  });

  it('fullHouse is exactly 3+2 and rejects five of a kind', () => {
    expect(scoreCategory('fullHouse', [3, 3, 3, 5, 5])).toBe(25);
    expect(scoreCategory('fullHouse', [5, 5, 3, 3, 3])).toBe(25);
    expect(scoreCategory('fullHouse', [3, 3, 3, 3, 3])).toBe(0);
    expect(scoreCategory('fullHouse', [3, 3, 4, 4, 5])).toBe(0);
    expect(scoreCategory('fullHouse', [1, 2, 3, 4, 5])).toBe(0);
  });

  it('smallStraight is 30 for any four in a row', () => {
    expect(scoreCategory('smallStraight', [1, 2, 3, 4, 6])).toBe(30);
    expect(scoreCategory('smallStraight', [2, 3, 4, 5, 5])).toBe(30);
    expect(scoreCategory('smallStraight', [3, 4, 5, 6, 1])).toBe(30);
    expect(scoreCategory('smallStraight', [1, 2, 3, 5, 6])).toBe(0);
  });

  it('largeStraight is 40 for a full five-die run', () => {
    expect(scoreCategory('largeStraight', [1, 2, 3, 4, 5])).toBe(40);
    expect(scoreCategory('largeStraight', [2, 3, 4, 5, 6])).toBe(40);
    expect(scoreCategory('largeStraight', [5, 4, 3, 2, 1])).toBe(40);
    expect(scoreCategory('largeStraight', [1, 2, 3, 4, 6])).toBe(0);
  });

  it('yahtzee is 50 for five equal dice', () => {
    expect(scoreCategory('yahtzee', [5, 5, 5, 5, 5])).toBe(50);
    expect(scoreCategory('yahtzee', [5, 5, 5, 5, 4])).toBe(0);
  });

  it('chance is the plain sum', () => {
    expect(scoreCategory('chance', [1, 2, 3, 4, 5])).toBe(15);
    expect(scoreCategory('chance', [6, 6, 6, 6, 6])).toBe(30);
  });

  it('never throws on odd input', () => {
    expect(scoreCategory('ones', [])).toBe(0);
    expect(scoreCategory('nope', [1, 2, 3, 4, 5])).toBe(0);
    expect(scoreCategory('chance', undefined)).toBe(0);
  });
});

describe('scoreAll', () => {
  it('returns a score for every category', () => {
    const all = scoreAll([1, 2, 3, 4, 5]);
    expect(Object.keys(all)).toHaveLength(13);
    expect(all).toMatchObject({
      ones: 1,
      twos: 2,
      threes: 3,
      fours: 4,
      fives: 5,
      sixes: 0,
      threeKind: 0,
      fourKind: 0,
      fullHouse: 0,
      smallStraight: 30,
      largeStraight: 40,
      yahtzee: 0,
      chance: 15,
    });
  });
});

describe('usedDiceIndices', () => {
  it('returns the matching dice for an upper row', () => {
    expect(usedDiceIndices('ones', [1, 2, 1, 3, 1])).toEqual([0, 2, 4]);
    expect(usedDiceIndices('sixes', [1, 2, 3, 4, 5])).toEqual([]);
  });

  it('returns the repeated dice for three/four of a kind', () => {
    expect(usedDiceIndices('threeKind', [6, 2, 6, 6, 1])).toEqual([0, 2, 3]);
    expect(usedDiceIndices('fourKind', [4, 4, 4, 4, 2])).toEqual([0, 1, 2, 3]);
    expect(usedDiceIndices('fourKind', [4, 4, 4, 2, 2])).toEqual([]);
  });

  it('returns four indices for a small straight and all five for big combos', () => {
    expect(usedDiceIndices('smallStraight', [1, 2, 3, 4, 6])).toEqual([0, 1, 2, 3]);
    const dice = [5, 2, 4, 3, 6];
    const idx = usedDiceIndices('smallStraight', dice);
    expect(idx).toHaveLength(4);
    expect(idx.map((i) => dice[i]).sort((a, b) => a - b)).toEqual([2, 3, 4, 5]);
    expect(usedDiceIndices('largeStraight', [1, 2, 3, 4, 5])).toEqual([0, 1, 2, 3, 4]);
    expect(usedDiceIndices('yahtzee', [3, 3, 3, 3, 3])).toEqual([0, 1, 2, 3, 4]);
    expect(usedDiceIndices('fullHouse', [3, 3, 3, 5, 5])).toEqual([0, 1, 2, 3, 4]);
    expect(usedDiceIndices('chance', [1, 2, 3, 4, 6])).toEqual([0, 1, 2, 3, 4]);
  });

  it('returns [] for invalid combos', () => {
    expect(usedDiceIndices('fullHouse', [3, 3, 3, 3, 3])).toEqual([]);
    expect(usedDiceIndices('smallStraight', [1, 2, 3, 5, 6])).toEqual([]);
    expect(usedDiceIndices('largeStraight', [1, 2, 3, 4, 6])).toEqual([]);
    expect(usedDiceIndices('yahtzee', [1, 2, 3, 4, 6])).toEqual([]);
    expect(usedDiceIndices('threeKind', [1, 1, 2, 2, 3])).toEqual([]);
  });
});

describe('scorecard helpers', () => {
  it('emptyCard starts with 13 nulls', () => {
    const card = emptyCard();
    expect(Object.keys(card)).toHaveLength(13);
    expect(Object.values(card).every((v) => v === null)).toBe(true);
    expect(isCardComplete(card)).toBe(false);
  });

  it('upperSum and upperBonus', () => {
    const card = emptyCard();
    card.ones = 3;
    card.twos = 6;
    card.threes = 9;
    card.fours = 12;
    card.fives = 15;
    card.sixes = 18;
    expect(upperSum(card)).toBe(63);
    expect(upperBonus(card)).toBe(35);

    card.sixes = 17;
    expect(upperSum(card)).toBe(62);
    expect(upperBonus(card)).toBe(0);
  });

  it('upperBonus ignores empty (null) rows', () => {
    const card = emptyCard();
    card.sixes = 30;
    card.fives = 25;
    card.fours = 8;
    expect(upperSum(card)).toBe(63);
    expect(upperBonus(card)).toBe(35);
  });

  it('totalScore adds filled categories plus the bonus', () => {
    const card = emptyCard();
    card.ones = 3;
    card.chance = 22;
    expect(totalScore(card)).toBe(25);

    card.sixes = 30;
    card.fives = 25;
    card.fours = 8;
    expect(totalScore(card)).toBe(3 + 30 + 25 + 8 + 22 + 35);
  });

  it('isCardComplete is true only with all 13 filled', () => {
    const card = emptyCard();
    for (const c of CATEGORIES) card[c.id] = 0;
    expect(isCardComplete(card)).toBe(true);
    card.chance = null;
    expect(isCardComplete(card)).toBe(false);
  });
});

describe('AI — chooseHold', () => {
  it('holds all five when a still-open category is at its maximum', () => {
    const card = emptyCard();
    expect(chooseHold([6, 6, 6, 6, 6], card, 2)).toEqual([true, true, true, true, true]);
    expect(chooseHold([1, 2, 3, 4, 5], card, 2)).toEqual([true, true, true, true, true]);
    expect(chooseHold([3, 3, 3, 5, 5], card, 2)).toEqual([true, true, true, true, true]);
  });

  it('keeps the most repeated face otherwise', () => {
    const card = emptyCard();
    card.ones = 0;
    card.twos = 0;
    card.threes = 0;
    card.fours = 0;
    card.fives = 0;
    card.sixes = 0;
    card.smallStraight = 0;
    card.largeStraight = 0;
    const hold = chooseHold([2, 2, 2, 5, 6], card, 2);
    expect(hold).toEqual([true, true, true, false, false]);
  });

  it('chases a four-die straight while straights are open', () => {
    const card = emptyCard();
    const hold = chooseHold([1, 2, 3, 4, 6], card, 2);
    expect(hold.filter(Boolean)).toHaveLength(4);
    expect(hold[4]).toBe(false);
  });

  it('returns 5 booleans and never throws for random input', () => {
    const rand = makeRandom(7);
    for (let i = 0; i < 200; i += 1) {
      const dice = randomDice(rand);
      const card = emptyCard();
      const rolls = Math.floor(rand() * 3);
      const hold = chooseHold(dice, card, rolls);
      expect(hold).toHaveLength(5);
      expect(hold.every((h) => typeof h === 'boolean')).toBe(true);
    }
  });

  it('holds everything when no rerolls are left', () => {
    expect(chooseHold([1, 2, 3, 4, 6], emptyCard(), 0)).toEqual([true, true, true, true, true]);
  });
});

describe('AI — chooseCategory', () => {
  it('takes a yahtzee when it is open', () => {
    expect(chooseCategory([4, 4, 4, 4, 4], emptyCard())).toBe('yahtzee');
  });

  it('takes a large straight when it is open', () => {
    expect(chooseCategory([2, 3, 4, 5, 6], emptyCard())).toBe('largeStraight');
  });

  it('prefers an upper row that outvalues the lower combos', () => {
    // 4x6 = 24 for sixes (+3 bonus progress) beats 25 for three/four of a kind.
    expect(chooseCategory([6, 6, 6, 6, 1], emptyCard())).toBe('sixes');
  });

  it('prefers the three-of-a-kind sum over a fixed 25 full house', () => {
    expect(chooseCategory([6, 6, 6, 5, 5], emptyCard())).toBe('threeKind');
  });

  it('always returns an open category, also on a near-full card', () => {
    const card = emptyCard();
    card.ones = 3;
    card.twos = 4;
    card.threes = 9;
    card.fours = 8;
    card.fives = 10;
    card.sixes = 12;
    card.threeKind = 20;
    card.fourKind = 18;
    card.fullHouse = 0;
    card.smallStraight = 30;
    card.largeStraight = 0;
    // Open: yahtzee, chance.

    const id = chooseCategory([6, 6, 6, 6, 6], card);
    expect(card[id]).toBeNull();
    expect(id).toBe('yahtzee');

    const id2 = chooseCategory([1, 1, 2, 3, 4], card);
    expect(card[id2]).toBeNull();
    expect(id2).toBe('chance');
  });

  it('dumps into the least valuable open row when nothing scores', () => {
    const card = emptyCard();
    for (const id of [
      'ones',
      'twos',
      'threes',
      'fours',
      'fives',
      'sixes',
      'threeKind',
      'fourKind',
      'fullHouse',
      'smallStraight',
      'largeStraight',
      'chance',
    ]) {
      card[id] = 0;
    }
    // Only yahtzee is open; nothing can be chosen but it.
    expect(chooseCategory([1, 2, 3, 4, 5], card)).toBe('yahtzee');
    expect(chooseCategory([1, 2, 3, 4, 5], emptyCard())).not.toBeNull();
  });

  it('picks a valid open id on a near-full card for random dice', () => {
    const rand = makeRandom(99);
    for (let i = 0; i < 150; i += 1) {
      const dice = randomDice(rand);
      const card = emptyCard();
      // Fill 10 of 13 rows like the last rounds of a real game.
      const shuffled = CATEGORIES.map((c) => c.id).sort(() => rand() - 0.5);
      for (const id of shuffled.slice(0, 10)) card[id] = scoreCategory(id, dice);
      const open = Object.entries(card)
        .filter(([, v]) => v === null)
        .map(([k]) => k);
      const id = chooseCategory(dice, card);
      expect(open).toContain(id);
      expect(card[id]).toBeNull();
    }
  });

  it('returns null only for a full card', () => {
    const card = emptyCard();
    for (const c of CATEGORIES) card[c.id] = 0;
    expect(chooseCategory([1, 2, 3, 4, 5], card)).toBeNull();
  });
});
