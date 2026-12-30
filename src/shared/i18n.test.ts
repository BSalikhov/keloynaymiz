import { en, formatNumber, resolveLanguage, ru, uz } from './i18n';

test('language: setting wins, then the first supported device language, then English', () => {
  expect(resolveLanguage('en', ['ru'])).toBe('en');
  expect(resolveLanguage('system', ['ru', 'en'])).toBe('ru');
  expect(resolveLanguage('system', ['de', 'ru'])).toBe('ru');
  expect(resolveLanguage('system', ['uz', 'ru'])).toBe('uz');
  expect(resolveLanguage('system', ['de', null])).toBe('en');
});

test('all languages have the same non-empty keys', () => {
  expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  expect(Object.keys(uz).sort()).toEqual(Object.keys(en).sort());
  for (const v of [en, ru, uz].flatMap((table) => Object.values(table))) expect(v.trim()).not.toBe('');
});

test('numbers are grouped', () => {
  expect(formatNumber(12480)).toBe('12\u00a0480');
  expect(formatNumber(1234567)).toBe('1\u00a0234\u00a0567');
  expect(formatNumber(999)).toBe('999');
});
