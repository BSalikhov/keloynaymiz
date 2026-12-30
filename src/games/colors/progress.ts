import { load, save } from '@/shared/storage';

import { LEVELS } from './levels';

export const GAME_ID = 'colors';
export const SAVE_VERSION = 1;

const KEY = `stars:${GAME_ID}`;

/** Best stars for each level, from the first. */
export type Stars = number[];

const isStars = (x: unknown): x is Stars =>
  Array.isArray(x) && x.length <= LEVELS.length && x.every((n) => Number.isInteger(n) && n >= 0 && n <= 3);

export const loadStars = async (): Promise<Stars> => (await load(KEY, 1, isStars)) ?? [];
export const saveStars = (stars: Stars) => save(KEY, 1, stars);

/** A new result never replaces a better one. */
export function withResult(stars: Stars, level: number, won: number): Stars {
  if (won <= (stars[level - 1] ?? 0)) return stars;
  const next = Array.from({ length: Math.max(stars.length, level) }, (_, i) => stars[i] ?? 0);
  next[level - 1] = won;
  return next;
}

export const isOpen = (stars: Stars, level: number) => level === 1 || (stars[level - 2] ?? 0) > 0;
