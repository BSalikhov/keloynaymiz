import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'keloynaymiz:';

// One queue for everything, so quick successive saves land in order and loads see them.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>, fallback: T): Promise<T> {
  const next = queue.then(job).catch(() => fallback); // blocked or full storage: keep playing, unsaved
  queue = next;
  return next;
}

async function read<T>(key: string, version: number, isValid: (x: unknown) => x is T): Promise<T | null> {
  const raw = await AsyncStorage.getItem(PREFIX + key);
  if (raw === null) return null;
  const box = JSON.parse(raw);
  return box?.v === version && isValid(box.data) ? box.data : null;
}

const write = (key: string, version: number, data: unknown) =>
  AsyncStorage.setItem(PREFIX + key, JSON.stringify({ v: version, data }));

export const load = <T>(key: string, version: number, isValid: (x: unknown) => x is T): Promise<T | null> =>
  enqueue<T | null>(() => read(key, version, isValid), null);

export const save = (key: string, version: number, data: unknown): Promise<void> =>
  enqueue(() => write(key, version, data), undefined);

export const remove = (key: string): Promise<void> => enqueue(() => AsyncStorage.removeItem(PREFIX + key), undefined);

export type Stats = { played: number; won: number; best: number };

const NO_STATS: Stats = { played: 0, won: 0, best: 0 };
const STATS_VERSION = 1;
const isStats = (x: unknown): x is Stats => {
  const s = x as Stats | null;
  return typeof s === 'object' && s !== null && [s.played, s.won, s.best].every(Number.isFinite);
};

export const loadStats = async (gameId: string): Promise<Stats> =>
  (await load(`stats:${gameId}`, STATS_VERSION, isStats)) ?? NO_STATS;

export const recordStats = (gameId: string, change: Partial<Stats>): Promise<void> =>
  enqueue(async () => {
    const key = `stats:${gameId}`;
    const old = (await read(key, STATS_VERSION, isStats).catch(() => null)) ?? NO_STATS;
    await write(key, STATS_VERSION, {
      played: old.played + (change.played ?? 0),
      won: old.won + (change.won ?? 0),
      best: Math.max(old.best, change.best ?? 0),
    });
  }, undefined);
