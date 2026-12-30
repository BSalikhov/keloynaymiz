// Color match on 8x8. Cells are 0-63, row by row from the top.
import type { Rng } from '@/shared/rng';

import { LEVELS, STAR_STEPS } from './levels';

export const SIZE = 8;
export const COLORS = 6;
const CELLS = SIZE * SIZE;
const POINTS = 10;

export type Gem = { id: number; color: number };
export type State = { level: number; board: Gem[]; nextId: number; score: number; moves: number };
/** One clearing: the gems that go, then the board once everything has fallen. */
export type Step = { cleared: number[]; board: Gem[]; gained: number };

const LINES: number[][] = Array.from({ length: SIZE }, (_, i) => [
  Array.from({ length: SIZE }, (_, j) => i * SIZE + j),
  Array.from({ length: SIZE }, (_, j) => j * SIZE + i),
]).flat();

/** Cells that are part of three or more in line, in order. */
export function matches(board: Gem[]): number[] {
  const found = new Set<number>();
  for (const line of LINES) {
    let start = 0;
    for (let i = 1; i <= SIZE; i++) {
      if (i < SIZE && board[line[i]].color === board[line[start]].color) continue;
      if (i - start >= 3) for (let k = start; k < i; k++) found.add(line[k]);
      start = i;
    }
  }
  return [...found].sort((a, b) => a - b);
}

export const areNeighbours = (a: number, b: number) =>
  Math.abs((a % SIZE) - (b % SIZE)) + Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) === 1;

export function swapped(board: Gem[], a: number, b: number): Gem[] {
  const next = board.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/** Every swap that lines something up: the two cells, and how many gems it clears at once. */
export function allSwaps(board: Gem[]): [number, number, number][] {
  const list: [number, number, number][] = [];
  for (let a = 0; a < CELLS; a++) {
    for (const b of [a + 1, a + SIZE]) {
      if (b >= CELLS || !areNeighbours(a, b)) continue;
      const count = matches(swapped(board, a, b)).length;
      if (count) list.push([a, b, count]);
    }
  }
  return list;
}

const pickColor = (rng: Rng) => Math.floor(rng() * COLORS);

const isPlayable = (board: Gem[]) => matches(board).length === 0 && allSwaps(board).length > 0;

/** Gives the gems new colours until the board is playable. */
function recolor(ids: number[], rng: Rng): Gem[] {
  for (;;) {
    const board: Gem[] = [];
    for (let cell = 0; cell < CELLS; cell++) {
      let color: number;
      const same = (step: number) => board[cell - step]?.color === color && board[cell - 2 * step]?.color === color;
      do color = pickColor(rng);
      while ((cell % SIZE > 1 && same(1)) || (cell >= 2 * SIZE && same(SIZE)));
      board.push({ id: ids[cell], color });
    }
    if (isPlayable(board)) return board;
  }
}

/** Mixes the same gems into a playable board; if that will not work, recolours them. */
export function reshuffle(board: Gem[], rng: Rng): Gem[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const next = board.slice();
    for (let i = CELLS - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    // Break up lines by trading each matched gem with a random one.
    for (let tries = 0, bad = matches(next); bad.length && tries < 100; tries++, bad = matches(next)) {
      const j = Math.floor(rng() * CELLS);
      [next[bad[0]], next[j]] = [next[j], next[bad[0]]];
    }
    if (isPlayable(next)) return next;
  }
  return recolor(board.map((g) => g.id), rng);
}

export const newLevel = (level: number, rng: Rng): State => ({
  level,
  board: recolor(Array.from({ length: CELLS }, (_, i) => i), rng),
  nextId: CELLS,
  score: 0,
  moves: LEVELS[level - 1].moves,
});

/** Null when the swap is not allowed. `shuffled` is set when the board had to be mixed afterwards. */
export function swap(state: State, a: number, b: number, rng: Rng): { state: State; steps: Step[]; shuffled: boolean } | null {
  if (!areNeighbours(a, b)) return null;
  let board = swapped(state.board, a, b);
  let nextId = state.nextId;
  let score = state.score;
  const steps: Step[] = [];
  for (let gone = matches(board); gone.length; gone = matches(board)) {
    const cleared = gone.map((cell) => board[cell].id);
    const next = board.slice();
    for (let col = 0; col < SIZE; col++) {
      let to = CELLS - SIZE + col;
      for (let from = to; from >= 0; from -= SIZE) {
        if (gone.includes(from)) continue;
        next[to] = board[from];
        to -= SIZE;
      }
      for (; to >= 0; to -= SIZE) next[to] = { id: nextId++, color: pickColor(rng) };
    }
    board = next;
    const gained = cleared.length * POINTS * (steps.length + 1);
    score += gained;
    steps.push({ cleared, board, gained });
  }
  if (!steps.length) return null;
  const shuffled = allSwaps(board).length === 0;
  if (shuffled) board = reshuffle(board, rng);
  return { state: { ...state, board, nextId, score, moves: state.moves - 1 }, steps, shuffled };
}

/** Scores needed for one, two and three stars. */
export const starScores = (level: number) => STAR_STEPS.map((x) => Math.ceil(LEVELS[level - 1].target * x));

/** Stars won once the level is over, or null while it goes on. */
export function outcome(state: State): number | null {
  const stars = starScores(state.level).filter((s) => state.score >= s).length;
  return state.moves <= 0 || stars === 3 ? stars : null;
}

export function isState(x: unknown): x is State {
  const s = x as State | null;
  const within = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high;
  return (
    typeof s === 'object' &&
    s !== null &&
    within(s.level, 1, LEVELS.length) &&
    within(s.score, 0, Number.MAX_SAFE_INTEGER) &&
    within(s.moves, 1, LEVELS[s.level - 1].moves) &&
    within(s.nextId, CELLS, Number.MAX_SAFE_INTEGER) &&
    Array.isArray(s.board) &&
    s.board.length === CELLS &&
    s.board.every((g) => typeof g === 'object' && g !== null && within(g.id, 0, s.nextId - 1) && within(g.color, 0, COLORS - 1)) &&
    new Set(s.board.map((g) => g.id)).size === CELLS &&
    isPlayable(s.board)
  );
}
