import { allSwaps, swap, type State } from './rules';

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Six colours laid out so that nothing lines up and no swap helps. */
export const STUCK = Array.from({ length: 64 }, (_, i) => ((i % 8) + 2 * (i >> 3)) % 6);

/** A state from 64 colours; ids follow the cells. */
export const at = (colors: number[], more: Partial<State> = {}): State => ({
  level: 1,
  board: colors.map((color, id) => ({ id, color })),
  nextId: 64,
  score: 0,
  moves: 10,
  ...more,
});

/** STUCK with some cells changed: put({ 0: 5, 9: 5 }). */
export const put = (changes: Record<number, number>) => STUCK.map((c, i) => changes[i] ?? c);

/** Plays one move the way a sensible person might: the swap that clears most at once. */
export function greedy(state: State, rng: () => number): State {
  let best: [number, number] = [0, 1];
  let most = 0;
  for (const [a, b, cleared] of allSwaps(state.board)) {
    if (cleared > most) [best, most] = [[a, b], cleared];
  }
  return swap(state, best[0], best[1], rng)!.state;
}
