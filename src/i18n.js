/**
 * Localization core: English / Russian / Ukrainian.
 *
 * Flat dot-key dictionary, tiny `t()` with {placeholder} interpolation, and a
 * locale picker that prefers ?lang=…, then a stored choice, then the browser
 * languages, then 'en'.
 *
 * Everything DOM-related is guarded, so the module is safe to import in
 * node/vitest without a DOM (the tests rely on that).
 *
 * Public API:
 *   LOCALES, DEFAULT_LOCALE, STORAGE_KEY, STRINGS, getLocale, setLocale,
 *   initLocale, pickLocale, isLocale, t, applyDocumentStrings
 */

/** Supported locales, in menu order. */
export const LOCALES = ['en', 'ru', 'uk'];

/** Fallback locale for unknown codes and missing keys. */
export const DEFAULT_LOCALE = 'en';

/** localStorage key holding the player's explicit choice. */
export const STORAGE_KEY = 'yahtzee:lang';

/* ------------------------------------------------------------------ */
/* dictionary                                                          */
/* ------------------------------------------------------------------ */

/**
 * All user-facing strings, flat dot keys, identical key sets in every locale.
 * `ru` reuses the wording that used to be hardcoded in the UI.
 * @type {Record<'en'|'ru'|'uk', Record<string, string>>}
 */
export const STRINGS = {
  en: {
    'app.title': 'Poker Dice — Yahtzee',
    'app.description':
      'An atmospheric 3D dice poker game: 1 to 4 players, humans and AI, 13 rounds.',

    'lang.label': 'Language',
    'lang.en': 'English',
    'lang.ru': 'Русский',
    'lang.uk': 'Українська',

    'linkedin.url': 'https://www.linkedin.com/in/lopatnov',
    'linkedin.name': 'O.Lopatnov',
    'linkedin.aria': 'O.Lopatnov on LinkedIn',

    'hud.player': 'Player',
    'hud.round': 'Round',
    'hud.rolls': 'Rolls',
    'hud.aiSuffix': ' · AI',

    'roll.btn': 'Roll',
    'roll.chooseCell': 'Pick a cell',
    'roll.botTurn': 'AI turn…',
    'roll.finished': 'Game over',

    'banner.turn': 'Player turn: {name}',

    'music.title': 'Music',
    'music.next': 'Next track',
    'music.playing': 'Music: {name} (click to turn off)',
    'music.paused': 'Music off',
    'music.fallback': 'Track',
    'music.nowPlaying': '♪ {name}',
    'music.volume': 'Music volume',
    'music.volumeValue': 'Music volume: {n}%',
    'music.track.carol': 'Carol of the Bells',
    'music.track.lounge': 'Lounge at the bar',
    'music.track.piano': 'Quiet piano',
    'music.track.jazz': 'Jam session',
    'music.track.ballad': 'Night ballad',

    'sound.on': 'Sound on',
    'sound.off': 'Sound off',

    'help.title': 'Combinations',
    'help.button': 'Scoring rules',
    'help.lead':
      'Each row of the scorecard is one combination. Here you can see what it means and what it scores.',
    'help.close': 'Close',
    'help.foot.upperLabel': 'Upper section:',
    'help.foot.bonus':
      'if the sum of the six upper rows is 63 or more, a +35 bonus is added on top.',
    'help.foot.rounds': 'Each combination is scored once per game — 13 rounds in total.',
    'help.foot.zero':
      'If a combination does not come up, you still have to score it: it then takes 0 points.',

    'setup.kicker': 'A vintage club · five dice · thirteen rounds',
    'setup.title': 'Poker Dice',
    'setup.sub': 'Classic Yahtzee at one table: humans and AI bots take turns.',
    'setup.playerCount': 'Number of players',
    'setup.human': 'Human',
    'setup.bot': 'AI bot',
    'setup.playerName': 'Player {n} name',
    'setup.playerType': 'Player {n} type',
    'setup.diceMaterial': 'Dice material for player {n}',
    'setup.start': 'Start game',
    'setup.hint':
      'Space rolls. Click a die to keep it. Click a scorecard cell to record points.',
    'setup.defaultHuman': 'Player {n}',
    'setup.defaultBot': 'Bot {n}',

    'scoreboard.category': 'Category',
    'scoreboard.upperSum': 'Upper sum',
    'scoreboard.bonus': 'Bonus',
    'scoreboard.total': 'Total',
    'scoreboard.upperSection': 'Upper section',
    'scoreboard.lowerSection': 'Lower section',
    'scoreboard.infoAria': 'What is this combination: {name}',
    'scoreboard.upperProgress': 'Upper section {sum} out of {target}',

    'final.kicker': 'Game complete · {rounds} rounds',
    'final.winner': 'Winner',
    'final.points': '{n} points',
    'final.tie': ' · tied on points',
    'final.mode.bot': 'AI',
    'final.mode.human': 'human',
    'final.newGame': 'New game',

    'cat.ones': 'Ones',
    'cat.twos': 'Twos',
    'cat.threes': 'Threes',
    'cat.fours': 'Fours',
    'cat.fives': 'Fives',
    'cat.sixes': 'Sixes',
    'cat.threeKind': 'Three of a kind',
    'cat.fourKind': 'Four of a kind',
    'cat.fullHouse': 'Full house',
    'cat.smallStraight': 'Small straight',
    'cat.largeStraight': 'Large straight',
    'cat.yahtzee': 'Yahtzee',
    'cat.chance': 'Chance',

    'diceSet.ivory': 'Ivory',
    'diceSet.amber': 'Amber',
    'diceSet.obsidian': 'Obsidian',
    'diceSet.jade': 'Jade',
  },

  ru: {
    'app.title': 'Покер на костях — Yahtzee',
    'app.description':
      'Атмосферная 3D-игра в покер на костях: от 1 до 4 игроков, люди и ИИ, 13 раундов.',

    'lang.label': 'Язык',
    'lang.en': 'English',
    'lang.ru': 'Русский',
    'lang.uk': 'Українська',

    'linkedin.url': 'https://www.linkedin.com/in/lopatnov',
    'linkedin.name': 'O.Lopatnov',
    'linkedin.aria': 'O.Lopatnov в LinkedIn',

    'hud.player': 'Игрок',
    'hud.round': 'Раунд',
    'hud.rolls': 'Броски',
    'hud.aiSuffix': ' · ИИ',

    'roll.btn': 'Бросить',
    'roll.chooseCell': 'Выберите клетку',
    'roll.botTurn': 'Ход ИИ…',
    'roll.finished': 'Партия окончена',

    'banner.turn': 'Ход игрока: {name}',

    'music.title': 'Музыка',
    'music.next': 'Следующая мелодия',
    'music.playing': 'Музыка: {name} (нажмите, чтобы выключить)',
    'music.paused': 'Музыка выключена',
    'music.fallback': 'Мелодия',
    'music.nowPlaying': '♪ {name}',
    'music.volume': 'Громкость музыки',
    'music.volumeValue': 'Громкость музыки: {n}%',
    'music.track.carol': 'Щедрик',
    'music.track.lounge': 'Лаунж у стойки',
    'music.track.piano': 'Тихий рояль',
    'music.track.jazz': 'Джем в баре',
    'music.track.ballad': 'Ночная баллада',

    'sound.on': 'Звук включён',
    'sound.off': 'Звук выключен',

    'help.title': 'Комбинации',
    'help.button': 'Правила комбинаций',
    'help.lead':
      'Каждая строка таблицы очков — одна комбинация. Здесь видно, что она значит и сколько приносит.',
    'help.close': 'Закрыть',
    'help.foot.upperLabel': 'Верхняя секция:',
    'help.foot.bonus':
      'если сумма шести верхних строк 63 и больше, сверху добавляется бонус +35.',
    'help.foot.rounds': 'Каждая комбинация записывается один раз за игру — всего 13 раундов.',
    'help.foot.zero':
      'Если комбинация не сложилась, её всё равно придётся записать: тогда в неё идут 0 очков.',

    'setup.kicker': 'Винтажный клуб · пять костей · тринадцать раундов',
    'setup.title': 'Покер на костях',
    'setup.sub': 'Классический Yahtzee за одним столом: люди и ИИ-боты по очереди.',
    'setup.playerCount': 'Количество игроков',
    'setup.human': 'Человек',
    'setup.bot': 'ИИ-бот',
    'setup.playerName': 'Имя игрока {n}',
    'setup.playerType': 'Тип игрока {n}',
    'setup.diceMaterial': 'Материал костей игрока {n}',
    'setup.start': 'Начать игру',
    'setup.hint':
      'Пробел — бросок. Клик по кости — оставить её. Клик по клетке таблицы — записать очки.',
    'setup.defaultHuman': 'Игрок {n}',
    'setup.defaultBot': 'Бот {n}',

    'scoreboard.category': 'Категория',
    'scoreboard.upperSum': 'Сумма верхней',
    'scoreboard.bonus': 'Бонус',
    'scoreboard.total': 'Итого',
    'scoreboard.upperSection': 'Верхняя секция',
    'scoreboard.lowerSection': 'Нижняя секция',
    'scoreboard.infoAria': 'Что это за комбинация: {name}',
    'scoreboard.upperProgress': 'Верхняя секция {sum} из {target}',

    'final.kicker': 'Партия завершена · {rounds} раундов',
    'final.winner': 'Победитель',
    'final.points': '{n} очков',
    'final.tie': ' · ничья по очкам',
    'final.mode.bot': 'ИИ',
    'final.mode.human': 'человек',
    'final.newGame': 'Новая игра',

    'cat.ones': 'Единицы',
    'cat.twos': 'Двойки',
    'cat.threes': 'Тройки',
    'cat.fours': 'Четвёрки',
    'cat.fives': 'Пятёрки',
    'cat.sixes': 'Шестёрки',
    'cat.threeKind': 'Сет',
    'cat.fourKind': 'Каре',
    'cat.fullHouse': 'Фулл-хаус',
    'cat.smallStraight': 'Малый стрит',
    'cat.largeStraight': 'Большой стрит',
    'cat.yahtzee': 'Яцзы',
    'cat.chance': 'Шанс',

    'diceSet.ivory': 'Слоновая кость',
    'diceSet.amber': 'Янтарь',
    'diceSet.obsidian': 'Обсидиан',
    'diceSet.jade': 'Нефрит',
  },

  uk: {
    'app.title': 'Покер на кістках — Yahtzee',
    'app.description':
      'Атмосферна 3D-гра в покер на кістках: від 1 до 4 гравців, люди та ШІ, 13 раундів.',

    'lang.label': 'Мова',
    'lang.en': 'English',
    'lang.ru': 'Русский',
    'lang.uk': 'Українська',

    'linkedin.url': 'https://www.linkedin.com/in/lopatnov',
    'linkedin.name': 'O.Lopatnov',
    'linkedin.aria': 'O.Lopatnov у LinkedIn',

    'hud.player': 'Гравець',
    'hud.round': 'Раунд',
    'hud.rolls': 'Кидки',
    'hud.aiSuffix': ' · ШІ',

    'roll.btn': 'Кинути',
    'roll.chooseCell': 'Оберіть клітинку',
    'roll.botTurn': 'Хід ШІ…',
    'roll.finished': 'Гру завершено',

    'banner.turn': 'Хід гравця: {name}',

    'music.title': 'Музика',
    'music.next': 'Наступна мелодія',
    'music.playing': 'Музика: {name} (натисніть, щоб вимкнути)',
    'music.paused': 'Музику вимкнено',
    'music.fallback': 'Мелодія',
    'music.nowPlaying': '♪ {name}',
    'music.volume': 'Гучність музики',
    'music.volumeValue': 'Гучність музики: {n}%',
    'music.track.carol': 'Щедрик',
    'music.track.lounge': 'Лаунж біля стійки',
    'music.track.piano': 'Тихе піаніно',
    'music.track.jazz': 'Джем у барі',
    'music.track.ballad': 'Нічна балада',

    'sound.on': 'Звук увімкнено',
    'sound.off': 'Звук вимкнено',

    'help.title': 'Комбінації',
    'help.button': 'Правила комбінацій',
    'help.lead':
      'Кожен рядок таблиці очок — це одна комбінація. Тут видно, що вона означає і скільки приносить.',
    'help.close': 'Закрити',
    'help.foot.upperLabel': 'Верхня секція:',
    'help.foot.bonus':
      'якщо сума шести верхніх рядків 63 і більше, зверху додається бонус +35.',
    'help.foot.rounds': 'Кожна комбінація записується один раз за гру — усього 13 раундів.',
    'help.foot.zero':
      'Якщо комбінація не склалася, її все одно доведеться записати: тоді до неї йдуть 0 очок.',

    'setup.kicker': 'Вінтажний клуб · п’ять кісток · тринадцять раундів',
    'setup.title': 'Покер на кістках',
    'setup.sub': 'Класичний Yahtzee за одним столом: люди та ШІ-боти ходять по черзі.',
    'setup.playerCount': 'Кількість гравців',
    'setup.human': 'Людина',
    'setup.bot': 'ШІ-бот',
    'setup.playerName': 'Ім’я гравця {n}',
    'setup.playerType': 'Тип гравця {n}',
    'setup.diceMaterial': 'Матеріал кісток гравця {n}',
    'setup.start': 'Почати гру',
    'setup.hint':
      'Пробіл — кидок. Клік по кістці — залишити її. Клік по клітинці таблиці — записати очки.',
    'setup.defaultHuman': 'Гравець {n}',
    'setup.defaultBot': 'Бот {n}',

    'scoreboard.category': 'Категорія',
    'scoreboard.upperSum': 'Сума верхньої',
    'scoreboard.bonus': 'Бонус',
    'scoreboard.total': 'Разом',
    'scoreboard.upperSection': 'Верхня секція',
    'scoreboard.lowerSection': 'Нижня секція',
    'scoreboard.infoAria': 'Що це за комбінація: {name}',
    'scoreboard.upperProgress': 'Верхня секція {sum} з {target}',

    'final.kicker': 'Гру завершено · {rounds} раундів',
    'final.winner': 'Переможець',
    'final.points': '{n} очок',
    'final.tie': ' · нічия за очками',
    'final.mode.bot': 'ШІ',
    'final.mode.human': 'людина',
    'final.newGame': 'Нова гра',

    'cat.ones': 'Одиниці',
    'cat.twos': 'Двійки',
    'cat.threes': 'Трійки',
    'cat.fours': 'Четвірки',
    'cat.fives': 'П’ятірки',
    'cat.sixes': 'Шістки',
    'cat.threeKind': 'Сет',
    'cat.fourKind': 'Каре',
    'cat.fullHouse': 'Фул-хаус',
    'cat.smallStraight': 'Малий стріт',
    'cat.largeStraight': 'Великий стріт',
    'cat.yahtzee': 'Яцзи',
    'cat.chance': 'Шанс',

    'diceSet.ivory': 'Слонова кістка',
    'diceSet.amber': 'Бурштин',
    'diceSet.obsidian': 'Обсидіан',
    'diceSet.jade': 'Нефрит',
  },
};

/* ------------------------------------------------------------------ */
/* state                                                               */
/* ------------------------------------------------------------------ */

let currentLocale = DEFAULT_LOCALE;

/** Keys already reported as missing, so the console is not flooded. */
const warnedKeys = new Set();

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

/**
 * True for an exact locale code we support ('en', 'ru', 'uk').
 * @param {unknown} code
 * @returns {boolean}
 */
export function isLocale(code) {
  return typeof code === 'string' && LOCALES.includes(code);
}

/**
 * 'ru-RU' / 'ru_RU' / ' RU ' -> 'ru'; anything unsupported -> null.
 * @param {unknown} code
 * @returns {string|null}
 */
function normalize(code) {
  if (typeof code !== 'string') return null;
  const base = code.trim().toLowerCase().split(/[-_]/)[0];
  return LOCALES.includes(base) ? base : null;
}

/**
 * First supported locale among a browser-style language list.
 * @param {unknown} languages
 * @returns {string|null}
 */
function fromNavigator(languages) {
  let list = [];
  if (Array.isArray(languages)) {
    list = languages;
  } else if (typeof languages === 'string') {
    list = [languages];
  }
  for (const code of list) {
    const hit = normalize(code);
    if (hit) return hit;
  }
  return null;
}

/**
 * Pure locale resolution, no DOM: ?lang=… > stored choice > browser > 'en'.
 * @param {{urlLang?: unknown, stored?: unknown, navigatorLanguages?: unknown}} [sources]
 * @returns {string} one of LOCALES
 */
export function pickLocale({ urlLang = null, stored = null, navigatorLanguages = null } = {}) {
  return (
    normalize(urlLang) ||
    normalize(stored) ||
    fromNavigator(navigatorLanguages) ||
    DEFAULT_LOCALE
  );
}

/** @returns {string|null} */
function readUrlLang() {
  try {
    if (typeof window === 'undefined' || !window.location) return null;
    return new URLSearchParams(window.location.search).get('lang');
  } catch {
    return null;
  }
}

/** @returns {string|null} */
function readStoredLocale() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** @returns {string[]} */
function readNavigatorLanguages() {
  try {
    if (typeof navigator === 'undefined') return [];
    if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
      return navigator.languages.slice();
    }
    return navigator.language ? [navigator.language] : [];
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* public API                                                          */
/* ------------------------------------------------------------------ */

/** Current locale code. @returns {string} */
export function getLocale() {
  return currentLocale;
}

/**
 * Switch locale. Unknown codes fall back to 'en'.
 * Persists to localStorage (when available) and refreshes the document only
 * after a successful switch; never throws in a DOM-less environment.
 * @param {string} locale
 * @param {{persist?: boolean}} [options]
 * @returns {string} the locale that is now active
 */
export function setLocale(locale, { persist = true } = {}) {
  const next = normalize(locale) || DEFAULT_LOCALE;
  currentLocale = next;

  if (persist) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode / file:// — the choice just does not stick */
    }
  }

  applyDocumentStrings();
  return currentLocale;
}

/**
 * Pick and apply the initial locale.
 * @returns {string} the active locale code
 */
export function initLocale() {
  const urlLang = readUrlLang();
  const stored = readStoredLocale();
  const code = pickLocale({
    urlLang,
    stored,
    navigatorLanguages: readNavigatorLanguages(),
  });
  // An explicit ?lang=… is worth remembering; a detected default is not.
  return setLocale(code, { persist: Boolean(normalize(urlLang)) });
}

/**
 * Look up a key in the active locale, interpolating {placeholders}.
 * Missing keys log once and come back as the key itself — never throws.
 * @param {string} key
 * @param {Record<string, unknown>} [vars]
 * @returns {string}
 */
export function t(key, vars) {
  const name = typeof key === 'string' ? key : String(key);
  const dict = STRINGS[currentLocale] || STRINGS[DEFAULT_LOCALE];
  let template = dict[name];

  if (template === undefined) {
    template = STRINGS[DEFAULT_LOCALE][name];
  }

  if (typeof template !== 'string') {
    if (!warnedKeys.has(name)) {
      warnedKeys.add(name);
      console.warn(`[yahtzee] missing i18n key: ${name} (${currentLocale})`);
    }
    return name;
  }

  if (!vars || typeof vars !== 'object') return template;

  return template.replace(/\{(\w+)\}/g, (match, token) => {
    const value = vars[token];
    if (
      value === undefined ||
      value === null ||
      typeof value === 'object' ||
      typeof value === 'function'
    ) {
      return match;
    }
    return String(value);
  });
}

/**
 * Push locale-dependent strings into the document (title, description, lang).
 * No-op without a DOM.
 */
export function applyDocumentStrings() {
  if (typeof document === 'undefined' || !document) return;
  const doc = document;

  try {
    if (doc.documentElement) doc.documentElement.lang = currentLocale;
  } catch {
    /* ignore */
  }

  try {
    doc.title = t('app.title');
  } catch {
    /* ignore */
  }

  try {
    const meta = doc.querySelector?.('meta[name="description"]');
    if (meta && typeof meta.setAttribute === 'function') {
      meta.setAttribute('content', t('app.description'));
    }
  } catch {
    /* ignore */
  }
}

export default { LOCALES, STRINGS, getLocale, setLocale, initLocale, pickLocale, t, applyDocumentStrings };
