import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALES,
  STRINGS,
  getLocale,
  initLocale,
  isLocale,
  pickLocale,
  setLocale,
  t,
} from './i18n.js';

describe('LOCALES', () => {
  it('ships exactly en, ru and uk', () => {
    expect(LOCALES).toEqual(['en', 'ru', 'uk']);
    expect(DEFAULT_LOCALE).toBe('en');
  });
});

describe('STRINGS', () => {
  it('has the same key set in every locale', () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    expect(enKeys.length).toBeGreaterThan(60);
    for (const locale of LOCALES) {
      expect(Object.keys(STRINGS[locale]).sort()).toEqual(enKeys);
    }
  });

  it('has no empty values', () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(STRINGS[locale])) {
        expect(typeof value, `${locale} ${key}`).toBe('string');
        expect(value.trim(), `${locale} ${key}`).not.toBe('');
      }
    }
  });

  it('covers all 13 categories, four dice sets and five music tracks', () => {
    const ids = [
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
    ];
    for (const locale of LOCALES) {
      for (const id of ids) expect(STRINGS[locale][`cat.${id}`]).toBeTruthy();
      for (const id of ['ivory', 'amber', 'obsidian', 'jade']) {
        expect(STRINGS[locale][`diceSet.${id}`]).toBeTruthy();
      }
      for (const id of ['carol', 'lounge', 'piano', 'jazz', 'ballad']) {
        expect(STRINGS[locale][`music.track.${id}`]).toBeTruthy();
      }
    }
  });

  it('keeps the LinkedIn link identical everywhere', () => {
    for (const locale of LOCALES) {
      expect(STRINGS[locale]['linkedin.url']).toBe('https://www.linkedin.com/in/lopatnov');
      expect(STRINGS[locale]['linkedin.name']).toBe('O.Lopatnov');
    }
  });
});

describe('t()', () => {
  beforeEach(() => {
    setLocale('en', { persist: false });
  });

  it('returns a non-empty string for a known key', () => {
    const value = t('cat.ones');
    expect(typeof value).toBe('string');
    expect(value).toBe('Ones');
  });

  it('follows the active locale', () => {
    setLocale('ru', { persist: false });
    expect(t('cat.ones')).toBe('Единицы');
    setLocale('uk', { persist: false });
    expect(t('cat.ones')).toBe('Одиниці');
    expect(getLocale()).toBe('uk');
  });

  it('interpolates {name}-style variables', () => {
    expect(t('banner.turn', { name: 'Анна' })).toBe('Player turn: Анна');
    setLocale('ru', { persist: false });
    expect(t('banner.turn', { name: 'Анна' })).toBe('Ход игрока: Анна');
    expect(t('final.points', { n: 42 })).toBe('42 очков');
  });

  it('interpolates several placeholders at once', () => {
    setLocale('en', { persist: false });
    expect(t('scoreboard.upperProgress', { sum: 20, target: 63 })).toBe(
      'Upper section 20 out of 63',
    );
  });

  it('leaves unknown placeholders untouched', () => {
    setLocale('en', { persist: false });
    expect(t('banner.turn')).toBe('Player turn: {name}');
  });

  it('returns the key itself for a missing key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('missing.key')).toBe('missing.key');
    expect(t('missing.key')).toBe('missing.key');
    // warned only once
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('never throws on odd input', () => {
    expect(() => t(undefined)).not.toThrow();
    expect(() => t('cat.ones', null)).not.toThrow();
  });
});

describe('setLocale()', () => {
  it('falls back to en for unknown codes', () => {
    setLocale('de', { persist: false });
    expect(getLocale()).toBe('en');
    setLocale('ru', { persist: false });
    expect(getLocale()).toBe('ru');
    setLocale('klingon', { persist: false });
    expect(getLocale()).toBe('en');
  });

  it('accepts region codes by their base language', () => {
    setLocale('uk-UA', { persist: false });
    expect(getLocale()).toBe('uk');
  });

  it('is safe without a DOM', () => {
    expect(typeof globalThis.document).toBe('undefined');
    expect(() => setLocale('en')).not.toThrow();
  });

  it('recognises supported codes', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('ru')).toBe(true);
    expect(isLocale('uk')).toBe(true);
    expect(isLocale('de')).toBe(false);
    expect(isLocale(null)).toBe(false);
  });
});

describe('pickLocale()', () => {
  const all = {
    urlLang: 'uk',
    stored: 'ru',
    navigatorLanguages: ['en-US'],
  };

  it('prefers the URL parameter', () => {
    expect(pickLocale(all)).toBe('uk');
  });

  it('falls back to the stored choice', () => {
    expect(pickLocale({ ...all, urlLang: null })).toBe('ru');
  });

  it('falls back to the browser languages', () => {
    expect(pickLocale({ ...all, urlLang: null, stored: null })).toBe('en');
    expect(pickLocale({ nav: 1, navigatorLanguages: ['de-DE', 'ru-RU'] })).toBe('ru');
  });

  it('falls back to en when nothing matches', () => {
    expect(pickLocale({ urlLang: 'de', stored: 'xx', navigatorLanguages: ['fr-FR'] })).toBe('en');
    expect(pickLocale()).toBe('en');
    expect(pickLocale({})).toBe('en');
  });

  it('handles region and case variants', () => {
    expect(pickLocale({ urlLang: 'UK-ua' })).toBe('uk');
    expect(pickLocale({ stored: ' ru ' })).toBe('ru');
    expect(pickLocale({ navigatorLanguages: 'ru-RU' })).toBe('ru');
  });
});

describe('initLocale()', () => {
  it('returns a supported locale without a DOM', () => {
    const code = initLocale();
    expect(LOCALES).toContain(code);
    expect(getLocale()).toBe(code);
  });
});
