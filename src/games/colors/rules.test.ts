import { seeded } from '@/shared/testing';

import { LEVELS } from './levels';
import { allSwaps, isState, matches, newLevel, outcome, reshuffle, swap } from './rules';
import { at, greedy, put, STUCK } from './testing';

const colorsOf = (s: { board: { color: number }[] }) => s.board.map((g) => g.color);

test('a new level has a full board, no ready matches, and a possible swap', () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = newLevel(1, seeded(seed));
    expect(s.board).toHaveLength(64);
    expect(matches(s.board)).toEqual([]);
    expect(allSwaps(s.board).length).toBeGreaterThan(0);
    expect(new Set(s.board.map((g) => g.id)).size).toBe(64);
    expect([s.score, s.moves, s.level]).toEqual([0, LEVELS[0].moves, 1]);
  }
});

test('three or more in a row or column match; two or a diagonal do not', () => {
  expect(matches(at(STUCK).board)).toEqual([]);
  expect(matches(at(put({ 0: 5, 1: 5, 2: 5 })).board)).toEqual([0, 1, 2]);
  expect(matches(at(put({ 0: 5, 8: 5, 16: 5, 24: 5 })).board)).toEqual([0, 8, 16, 24]);
  expect(matches(at(put({ 7: 5, 8: 5, 9: 5 })).board)).toEqual([]); // not across the edge
  // An L clears whole.
  expect(matches(at(put({ 0: 5, 1: 5, 2: 5, 8: 5, 16: 5 })).board)).toEqual([0, 1, 2, 8, 16]);
});

// Row 0 becomes 5 5 _ with a 5 below the gap: swapping cells 2 and 10 lines up three.
const READY = put({ 0: 5, 1: 5, 2: 0, 10: 5 });

test('a swap that lines up three clears them, costs a move and scores 10 a gem', () => {
  const s = at(READY);
  const { state, steps } = swap(s, 2, 10, seeded(1))!;
  expect(steps[0].cleared.map((id) => s.board.findIndex((g) => g.id === id)).sort((a, b) => a - b)).toEqual([0, 1, 10]);
  expect(steps[0].gained).toBe(30);
  expect(state.moves).toBe(9);
  expect(state.score).toBe(steps.reduce((n, x) => n + x.gained, 0));
  expect(state.board).toHaveLength(64);
  expect(matches(state.board)).toEqual([]);
  expect(new Set(state.board.map((g) => g.id)).size).toBe(64);
});

test('gems above a cleared one fall, and new ones come in on top', () => {
  // Clearing cells 56-58 (bottom row) drops columns 0-2 by one.
  const s = at(put({ 56: 1, 57: 1, 58: 0, 50: 1 }));
  const { steps } = swap(s, 58, 50, seeded(1))!;
  const after = steps[0].board;
  expect(after[56].id).toBe(48);
  expect(after[8].id).toBe(0);
  expect(after[58].id).toBe(58); // swapped up to 50, then fell back into the gap
  for (const cell of [0, 1, 2]) expect(after[cell].id).toBeGreaterThanOrEqual(64);
  expect(after[3].id).toBe(3);
});

test('each link of a chain is worth more', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { steps } = swap(at(READY), 2, 10, seeded(seed))!;
    steps.forEach((x, i) => expect(x.gained).toBe(x.cleared.length * 10 * (i + 1)));
    if (steps.length > 1) return;
  }
  throw new Error('no chain seen');
});

test('a swap that lines up nothing, or of cells that do not touch, is refused', () => {
  const s = at(READY);
  expect(swap(s, 20, 21, seeded(1))).toBeNull();
  expect(swap(s, 0, 2, seeded(1))).toBeNull();
  expect(swap(s, 7, 8, seeded(1))).toBeNull(); // ends of two rows
  expect(swap(s, 2, 2, seeded(1))).toBeNull();
});

test('swap leaves its input alone', () => {
  const s = at(READY);
  const copy = JSON.parse(JSON.stringify(s));
  swap(s, 2, 10, seeded(1));
  expect(s).toEqual(copy);
});

test('a stuck board is reshuffled: same gems, no matches, a swap to make', () => {
  const s = at(STUCK);
  expect(allSwaps(s.board)).toEqual([]);
  const board = reshuffle(s.board, seeded(4));
  expect(board.map((g) => g.id).sort((a, b) => a - b)).toEqual(s.board.map((g) => g.id));
  expect(matches(board)).toEqual([]);
  expect(allSwaps(board).length).toBeGreaterThan(0);
});

test('a board that no shuffle can save gets new colours', () => {
  const board = reshuffle(at(Array(64).fill(3)).board, seeded(4));
  expect(matches(board)).toEqual([]);
  expect(allSwaps(board).length).toBeGreaterThan(0);
});

test('no swap ever leaves a stuck or matching board', () => {
  const rng = seeded(9);
  for (let g = 0; g < 40; g++) {
    let s = { ...newLevel(30, rng), moves: 60 };
    while (s.moves > 0) {
      s = greedy(s, rng);
      expect(matches(s.board)).toEqual([]);
      expect(allSwaps(s.board).length).toBeGreaterThan(0);
    }
  }
});

test('a level ends when moves run out, or at three stars', () => {
  const { target } = LEVELS[0];
  const end = (score: number, moves: number) => outcome(at(colorsOf(at(READY)), { score, moves }));
  expect(end(0, 5)).toBeNull();
  expect(end(target, 5)).toBeNull(); // go on for more stars
  expect(end(target - 10, 0)).toBe(0);
  expect(end(target, 0)).toBe(1);
  expect(end(Math.ceil(target * 1.3), 0)).toBe(2);
  expect(end(Math.ceil(target * 1.6), 5)).toBe(3);
});

test('isState rejects damaged saves', () => {
  const s = at(READY);
  expect(isState(s)).toBe(true);
  expect(isState(JSON.parse(JSON.stringify(newLevel(30, seeded(1)))))).toBe(true);
  const gem = (change: object) => ({ ...s, board: [{ ...s.board[0], ...change }, ...s.board.slice(1)] });
  for (const bad of [
    null, {}, { ...s, level: 0 }, { ...s, level: 31 }, { ...s, score: -1 }, { ...s, moves: 0 }, { ...s, moves: 999 },
    { ...s, board: s.board.slice(1) }, { ...s, board: 'x' }, { ...s, nextId: 3 },
    gem({ color: 6 }), gem({ id: 1 }), { ...s, board: [null, ...s.board.slice(1)] }, at(STUCK),
  ]) {
    expect(isState(bad)).toBe(false);
  }
});
