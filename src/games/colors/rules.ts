// Color match on 8x8. Cells are 0-63, row by row from the top.
import type { Rng } from '@/shared/rng';

import { LEVELS, STAR_STEPS } from './levels';

export const SIZE = 8;
export const COLORS = 6;
const CELLS = SIZE * SIZE;
const POINTS = 10;

/** What a gem can do when it goes: burst around it, clear its row and column, or take a whole colour. */
export type Power = 'fire' | 'bolt' | 'prism';
/** A crystal (prism) keeps the colour it was made from, but never lines up by it. */
export type Gem = { id: number; color: number; power?: Power };
export type State = { level: number; board: Gem[]; nextId: number; score: number; moves: number };
/** A new power gem, and the gems (by id) that united into it. */
export type Made = { cell: number; gem: Gem; from: number[] };
/** A power gem going off. The last three come from swapping two of them. `reach` is what it hits. */
export type Blast = { cell: number; kind: Power | 'bigFire' | 'star' | 'triple'; reach: number[] };
/** One clearing: what goes and why, then the board once everything has fallen. */
export type Step = { cleared: number[]; made: Made[]; blasts: Blast[]; board: Gem[]; gained: number };

const LINES: number[][] = Array.from({ length: SIZE }, (_, i) => [
  Array.from({ length: SIZE }, (_, j) => i * SIZE + j),
  Array.from({ length: SIZE }, (_, j) => j * SIZE + i),
]).flat();

const rowOf = (cell: number) => Math.floor(cell / SIZE);
const colOf = (cell: number) => cell % SIZE;
const ALL = Array.from({ length: CELLS }, (_, i) => i);

/** Lines of three or more of one colour, in order. */
function runs(board: Gem[]): number[][] {
  const found: number[][] = [];
  for (const line of LINES) {
    let start = 0;
    for (let i = 1; i <= SIZE; i++) {
      const [gem, first] = [board[line[i]], board[line[start]]];
      if (i < SIZE && gem.color === first.color && gem.power !== 'prism' && first.power !== 'prism') continue;
      if (i - start >= 3) found.push(line.slice(start, i));
      start = i;
    }
  }
  return found;
}

/** Cells that are part of three or more in line, in order. */
export const matches = (board: Gem[]): number[] => [...new Set(runs(board).flat())].sort((a, b) => a - b);

export const areNeighbours = (a: number, b: number) =>
  Math.abs(colOf(a) - colOf(b)) + Math.abs(rowOf(a) - rowOf(b)) === 1;

export function swapped(board: Gem[], a: number, b: number): Gem[] {
  const next = board.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/** What goes at once: cells, the power gems that go off, and the ones that are made (without their ids yet). */
type Strike = { gone: Set<number>; blasts: Blast[]; forged: { cell: number; color: number; power: Power; from: number[] }[] };

const around = (cell: number, reach: number) =>
  ALL.filter((c) => Math.abs(colOf(c) - colOf(cell)) <= reach && Math.abs(rowOf(c) - rowOf(cell)) <= reach);
/** Rows and columns through the cell; `wide` adds the ones beside them. */
const cross = (cell: number, wide = 0) =>
  ALL.filter((c) => Math.abs(colOf(c) - colOf(cell)) <= wide || Math.abs(rowOf(c) - rowOf(cell)) <= wide);
const diagonals = (cell: number) => ALL.filter((c) => Math.abs(colOf(c) - colOf(cell)) === Math.abs(rowOf(c) - rowOf(cell)));
const ofColor = (board: Gem[], color: number) => ALL.filter((c) => board[c].color === color && board[c].power !== 'prism');

function mostCommon(board: Gem[]): number {
  const counts = Array.from({ length: COLORS }, (_, color) => ofColor(board, color).length);
  return counts.indexOf(Math.max(...counts));
}

/** Clears these cells, and whatever the power gems among them hit, and so on. `spent` ones no longer go off. */
function explode(board: Gem[], cells: number[], blasts: Blast[] = [], spent: number[] = []): Pick<Strike, 'gone' | 'blasts'> {
  const gone = new Set<number>(spent);
  const queue = [...cells];
  for (let cell = queue.shift(); cell !== undefined; cell = queue.shift()) {
    if (gone.has(cell)) continue;
    gone.add(cell);
    const { power } = board[cell];
    if (!power) continue;
    const reach = power === 'fire' ? around(cell, 1) : power === 'bolt' ? cross(cell) : ofColor(board, mostCommon(board));
    blasts.push({ cell, kind: power, reach });
    queue.push(...reach);
  }
  return { gone, blasts };
}

/** Two gems that go off just by trading places: a crystal with anything, or two power gems. `b` is where the move ended. */
function combine(board: Gem[], a: number, b: number): Strike | null {
  const [one, two] = [board[a].power, board[b].power];
  const forged: Strike['forged'] = [];
  if (one !== 'prism' && two !== 'prism') {
    if (!one || !two) return null;
    const [kind, reach]: [Blast['kind'], number[]] =
      one !== two
        ? ['triple', cross(b, 1)]
        : one === 'fire'
          ? ['bigFire', around(b, 2)]
          : ['star', [...new Set([...cross(b), ...diagonals(b)])]];
    return { ...explode(board, reach, [{ cell: b, kind, reach }], [a, b]), forged };
  }
  if (one === two) return { ...explode(board, ALL, [{ cell: b, kind: 'prism', reach: ALL }], ALL), forged };
  const [prism, other] = one === 'prism' ? [a, b] : [b, a];
  const { color, power } = board[other];
  const reach = ofColor(board, color);
  // A crystal lends the other gem's power to its whole colour.
  const lent = power ? board.map((g, c) => (reach.includes(c) ? { ...g, power } : g)) : board;
  return { ...explode(lent, reach, [{ cell: prism, kind: 'prism', reach }], [prism]), forged };
}

/** What the lines on the board clear and make. A new power gem goes where a gem was moved to, if it can. */
function lineUp(board: Gem[], moved: number[]): Strike | null {
  const groups: number[][][] = [];
  for (const run of runs(board)) {
    // Lines that cross are one group. A line can join two groups that were apart until now.
    const touching = groups.filter((g) => g.some((other) => other.some((c) => run.includes(c))));
    for (const g of touching) groups.splice(groups.indexOf(g), 1);
    groups.push([...touching.flat(), run]);
  }
  if (!groups.length) return null;
  const forged = groups.flatMap((group) => {
    const longest = group.reduce((x, y) => (y.length > x.length ? y : x));
    const power: Power | null = longest.length >= 5 ? 'prism' : group.length > 1 ? 'bolt' : longest.length === 4 ? 'fire' : null;
    if (!power) return [];
    const cells = [...new Set(group.flat())];
    const crossing = cells.find((c) => group.filter((run) => run.includes(c)).length > 1);
    const cell = moved.find((c) => cells.includes(c)) ?? crossing ?? longest[Math.floor(longest.length / 2)];
    return [{ cell, color: board[cell].color, power, from: cells.map((c) => board[c].id) }];
  });
  return { ...explode(board, groups.flat(2)), forged };
}

/** What a swap that has just been made sets off, or null. */
const strike = (board: Gem[], a: number, b: number) => combine(board, a, b) ?? lineUp(board, [b, a]);

/** Every swap that sets something off: the two cells, and how many gems it clears at once. */
export function allSwaps(board: Gem[]): [number, number, number][] {
  const list: [number, number, number][] = [];
  for (let a = 0; a < CELLS; a++) {
    for (const b of [a + 1, a + SIZE]) {
      if (b >= CELLS || !areNeighbours(a, b)) continue;
      const count = strike(swapped(board, a, b), a, b)?.gone.size;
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
  for (let hit = strike(board, a, b); hit; hit = lineUp(board, [])) {
    const { gone, blasts, forged } = hit;
    const cleared = [...gone].sort((x, y) => x - y).map((cell) => board[cell].id);
    const made = forged.map(({ cell, color, power, from }) => ({ cell, gem: { id: nextId++, color, power }, from }));
    const next = board.slice();
    for (const { cell, gem } of made) {
      next[cell] = gem;
      gone.delete(cell);
    }
    const left = next.slice();
    for (let col = 0; col < SIZE; col++) {
      let to = CELLS - SIZE + col;
      for (let from = to; from >= 0; from -= SIZE) {
        if (gone.has(from)) continue;
        next[to] = left[from];
        to -= SIZE;
      }
      for (; to >= 0; to -= SIZE) next[to] = { id: nextId++, color: pickColor(rng) };
    }
    board = next;
    const gained = cleared.length * POINTS * (steps.length + 1);
    score += gained;
    steps.push({ cleared, made, blasts, board, gained });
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
    s.board.every((g) => typeof g === 'object' && g !== null && within(g.id, 0, s.nextId - 1) && within(g.color, 0, COLORS - 1) &&
        [undefined, 'fire', 'bolt', 'prism'].includes(g.power)) &&
    new Set(s.board.map((g) => g.id)).size === CELLS &&
    isPlayable(s.board)
  );
}
