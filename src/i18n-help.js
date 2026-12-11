/**
 * Localized help texts for the 13 scorecard combinations (en / ru / uk).
 *
 * The structure mirrors HELP in src/ui/help.js: every entry is
 * { id, name, points, hint, example, hl }, where `id`, `example` and `hl` are
 * locale-independent and must stay byte-identical in all three languages.
 * Only `name`, `points` and `hint` are translated.
 */

/** @typedef {{ id: string, name: string, points: string, hint: string, example: number[], hl: number[] }} HelpEntry */

const EN = [
  {
    id: 'ones',
    name: 'Ones',
    points: 'Sum of all dice showing 1',
    hint: 'Count only the dice showing 1. The rest score nothing.',
    example: [1, 1, 1, 3, 6],
    hl: [0, 1, 2],
  },
  {
    id: 'twos',
    name: 'Twos',
    points: 'Sum of all dice showing 2',
    hint: 'Count only the dice showing 2.',
    example: [2, 2, 4, 5, 6],
    hl: [0, 1],
  },
  {
    id: 'threes',
    name: 'Threes',
    points: 'Sum of all dice showing 3',
    hint: 'Count only the dice showing 3.',
    example: [3, 3, 3, 1, 5],
    hl: [0, 1, 2],
  },
  {
    id: 'fours',
    name: 'Fours',
    points: 'Sum of all dice showing 4',
    hint: 'Count only the dice showing 4.',
    example: [4, 4, 1, 2, 6],
    hl: [0, 1],
  },
  {
    id: 'fives',
    name: 'Fives',
    points: 'Sum of all dice showing 5',
    hint: 'Count only the dice showing 5.',
    example: [5, 5, 5, 2, 3],
    hl: [0, 1, 2],
  },
  {
    id: 'sixes',
    name: 'Sixes',
    points: 'Sum of all dice showing 6',
    hint: 'Count only the dice showing 6.',
    example: [6, 6, 1, 3, 4],
    hl: [0, 1],
  },
  {
    id: 'threeKind',
    name: 'Three of a Kind',
    points: 'Sum of all five dice',
    hint: 'You need at least three matching dice. The score is the sum of all five dice, not just the trio.',
    example: [4, 4, 4, 2, 1],
    hl: [0, 1, 2],
  },
  {
    id: 'fourKind',
    name: 'Four of a Kind',
    points: 'Sum of all five dice',
    hint: 'You need at least four matching dice. The score is the sum of all five.',
    example: [5, 5, 5, 5, 2],
    hl: [0, 1, 2, 3],
  },
  {
    id: 'fullHouse',
    name: 'Full House',
    points: 'Always 25 points',
    hint: 'Three dice of one number and two of another. The sum does not matter, it is always exactly 25.',
    example: [3, 3, 3, 6, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'smallStraight',
    name: 'Small Straight',
    points: 'Always 30 points',
    hint: 'Four dice in a row: 1-2-3-4, 2-3-4-5 or 3-4-5-6. The fifth one can be anything.',
    example: [1, 2, 3, 4, 6],
    hl: [0, 1, 2, 3],
  },
  {
    id: 'largeStraight',
    name: 'Large Straight',
    points: 'Always 40 points',
    hint: 'Five dice in a row: 1-2-3-4-5 or 2-3-4-5-6.',
    example: [2, 3, 4, 5, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'yahtzee',
    name: 'Yahtzee',
    points: 'Always 50 points',
    hint: 'All five dice are the same. The rarest and most valuable combination.',
    example: [6, 6, 6, 6, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'chance',
    name: 'Chance',
    points: 'Sum of all five dice',
    hint: 'Just the sum of every die, no conditions. The fallback when nothing else fits.',
    example: [6, 5, 4, 3, 2],
    hl: [0, 1, 2, 3, 4],
  },
];

const RU = [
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

const UK = [
  {
    id: 'ones',
    name: 'Одиниці',
    points: 'Сума кубиків з одиницею',
    hint: 'Рахуй лише кубики, де випала 1. Решта кубиків не дають очок.',
    example: [1, 1, 1, 3, 6],
    hl: [0, 1, 2],
  },
  {
    id: 'twos',
    name: 'Двійки',
    points: 'Сума кубиків з двійкою',
    hint: 'Рахуй лише кубики, де випала 2.',
    example: [2, 2, 4, 5, 6],
    hl: [0, 1],
  },
  {
    id: 'threes',
    name: 'Трійки',
    points: 'Сума кубиків з трійкою',
    hint: 'Рахуй лише кубики, де випала 3.',
    example: [3, 3, 3, 1, 5],
    hl: [0, 1, 2],
  },
  {
    id: 'fours',
    name: 'Четвірки',
    points: 'Сума кубиків з четвіркою',
    hint: 'Рахуй лише кубики, де випала 4.',
    example: [4, 4, 1, 2, 6],
    hl: [0, 1],
  },
  {
    id: 'fives',
    name: 'П’ятірки',
    points: 'Сума кубиків з п’ятіркою',
    hint: 'Рахуй лише кубики, де випала 5.',
    example: [5, 5, 5, 2, 3],
    hl: [0, 1, 2],
  },
  {
    id: 'sixes',
    name: 'Шістки',
    points: 'Сума кубиків з шісткою',
    hint: 'Рахуй лише кубики, де випала 6.',
    example: [6, 6, 1, 3, 4],
    hl: [0, 1],
  },
  {
    id: 'threeKind',
    name: 'Трійка',
    points: 'Сума всіх п’яти кубиків',
    hint: 'Потрібно щонайменше три однакові кубики. Очки — сума всіх п’яти кубиків, а не лише трійки.',
    example: [4, 4, 4, 2, 1],
    hl: [0, 1, 2],
  },
  {
    id: 'fourKind',
    name: 'Каре',
    points: 'Сума всіх п’яти кубиків',
    hint: 'Потрібно щонайменше чотири однакові кубики. Очки — сума всіх п’яти.',
    example: [5, 5, 5, 5, 2],
    hl: [0, 1, 2, 3],
  },
  {
    id: 'fullHouse',
    name: 'Фул-хаус',
    points: 'Завжди 25 очок',
    hint: 'Три кубики одного числа і два — іншого. Сума не важлива, завжди рівно 25.',
    example: [3, 3, 3, 6, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'smallStraight',
    name: 'Малий стріт',
    points: 'Завжди 30 очок',
    hint: 'Чотири кубики підряд: 1-2-3-4, 2-3-4-5 або 3-4-5-6. П’ятий — будь-який.',
    example: [1, 2, 3, 4, 6],
    hl: [0, 1, 2, 3],
  },
  {
    id: 'largeStraight',
    name: 'Великий стріт',
    points: 'Завжди 40 очок',
    hint: 'П’ять кубиків підряд: 1-2-3-4-5 або 2-3-4-5-6.',
    example: [2, 3, 4, 5, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'yahtzee',
    name: 'Ятзі',
    points: 'Завжди 50 очок',
    hint: 'Усі п’ять кубиків однакові. Найрідкісніша і найцінніша комбінація.',
    example: [6, 6, 6, 6, 6],
    hl: [0, 1, 2, 3, 4],
  },
  {
    id: 'chance',
    name: 'Шанс',
    points: 'Сума всіх п’яти кубиків',
    hint: 'Просто сума всіх кубиків без жодних умов. Запасний варіант, коли нічого не склалося.',
    example: [6, 5, 4, 3, 2],
    hl: [0, 1, 2, 3, 4],
  },
];

/** Help entries per locale. ids, example and hl are identical in every locale. */
export const HELP_BY_LOCALE = { en: EN, ru: RU, uk: UK };

/** Help entries for `locale`, falling back to English for anything unknown. */
export function getHelp(locale) {
  return HELP_BY_LOCALE[locale] || HELP_BY_LOCALE.en;
}

export default HELP_BY_LOCALE;
