import AsyncStorage from '@react-native-async-storage/async-storage';

import { load, loadStats, recordStats, remove, save } from './storage';

const isNum = (x: unknown): x is number => typeof x === 'number';

beforeEach(() => AsyncStorage.clear());

test('a saved value loads back', async () => {
  await save('k', 1, 5);
  expect(await load('k', 1, isNum)).toBe(5);
  await remove('k');
  expect(await load('k', 1, isNum)).toBeNull();
});

test('missing, other version, invalid data and broken JSON all load as null', async () => {
  expect(await load('none', 1, isNum)).toBeNull();
  await save('k', 1, 5);
  expect(await load('k', 2, isNum)).toBeNull();
  await save('k', 1, 'x');
  expect(await load('k', 1, isNum)).toBeNull();
  for (const raw of ['{oops', 'null', '7']) {
    await AsyncStorage.setItem('keloynaymiz:k', raw);
    expect(await load('k', 1, isNum)).toBeNull();
  }
});

test('blocked storage does not throw', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('blocked'));
  jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(new Error('blocked'));
  await expect(save('k', 1, 5)).resolves.toBeUndefined();
  await expect(load('k', 1, isNum)).resolves.toBeNull();
  await expect(remove('k')).resolves.toBeUndefined();
  await save('k', 1, 6); // later saves still work
  expect(await load('k', 1, isNum)).toBe(6);
});

test('saves finish in the order they were made, and load sees them', async () => {
  void save('k', 1, 1);
  void save('k', 1, 2);
  void save('k', 1, 3);
  expect(await load('k', 1, isNum)).toBe(3);
});

test('stats start at zero, add up, and best never goes down', async () => {
  expect(await loadStats('g')).toEqual({ played: 0, won: 0, best: 0 });
  await Promise.all([recordStats('g', { played: 1, best: 50 }), recordStats('g', { played: 1, won: 1, best: 20 })]);
  expect(await loadStats('g')).toEqual({ played: 2, won: 1, best: 50 });
});
