import { describe, expect, it } from 'vitest';
import { HELP_BY_LOCALE, getHelp } from './i18n-help.js';

const LOCALES = ['en', 'ru', 'uk'];

const IDS = [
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

describe('HELP_BY_LOCALE structure', () => {
  it('has an array of 13 entries for every locale', () => {
    for (const locale of LOCALES) {
      expect(Array.isArray(HELP_BY_LOCALE[locale]), locale).toBe(true);
      expect(HELP_BY_LOCALE[locale].length, locale).toBe(13);
    }
  });

  it('uses the same ids in scorecard order in every locale', () => {
    for (const locale of LOCALES) {
      expect(
        HELP_BY_LOCALE[locale].map((entry) => entry.id),
        locale,
      ).toEqual(IDS);
    }
  });

  it('keeps example and hl arrays identical across locales', () => {
    const base = HELP_BY_LOCALE.en;
    for (const locale of LOCALES) {
      const entries = HELP_BY_LOCALE[locale];
      entries.forEach((entry, index) => {
        expect(entry.example, `${locale}/${entry.id} example`).toEqual(base[index].example);
        expect(entry.hl, `${locale}/${entry.id} hl`).toEqual(base[index].hl);
        expect(entry.example, `${locale}/${entry.id} example size`).toHaveLength(5);
        expect(entry.hl.length, `${locale}/${entry.id} hl`).toBeGreaterThan(0);
        expect(entry.hl.length, `${locale}/${entry.id} hl in range`).toBeLessThanOrEqual(5);
      });
    }
  });

  it('fills name, points and hint in every locale', () => {
    for (const locale of LOCALES) {
      for (const entry of HELP_BY_LOCALE[locale]) {
        for (const field of ['name', 'points', 'hint']) {
          expect(typeof entry[field], `${locale}/${entry.id} ${field}`).toBe('string');
          expect(entry[field].trim().length, `${locale}/${entry.id} ${field}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('does not leak the English name into ru and uk', () => {
    HELP_BY_LOCALE.en.forEach((entry, index) => {
      expect(HELP_BY_LOCALE.ru[index].name).not.toBe(entry.name);
      expect(HELP_BY_LOCALE.uk[index].name).not.toBe(entry.name);
    });
  });
});

describe('getHelp', () => {
  it('returns the entries for a known locale', () => {
    expect(getHelp('ru')).toBe(HELP_BY_LOCALE.ru);
    expect(getHelp('uk')).toBe(HELP_BY_LOCALE.uk);
    expect(getHelp('en')).toBe(HELP_BY_LOCALE.en);
  });

  it('falls back to English for an unknown locale', () => {
    expect(getHelp('de')).toBe(HELP_BY_LOCALE.en);
    expect(getHelp(undefined)).toBe(HELP_BY_LOCALE.en);
    expect(getHelp('')).toBe(HELP_BY_LOCALE.en);
  });
});

describe('default export', () => {
  it('is the locale map itself', () => {
    expect(HELP_BY_LOCALE).toHaveProperty('en');
    expect(HELP_BY_LOCALE.en).toHaveLength(13);
  });
});
