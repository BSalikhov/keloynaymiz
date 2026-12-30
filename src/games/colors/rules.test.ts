import { seeded } from '@/shared/testing';

import { LEVELS } from './levels';
import { allSwaps, isState, matches, newLevel, outcome, reshuffle, swap, type Power, type State } from './rules';
import { at, greedy, put, STUCK, withPowers } from './testing';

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
  const s = withPowers(at(READY), { 2: 'fire', 3: 'bolt', 40: 'prism' });
  const copy = JSON.parse(JSON.stringify(s));
  swap(s, 2, 10, seeded(1));
  expect(s).toEqual(copy);
});

const cellsOf = (s: State, ids: number[]) => ids.map((id) => s.board.findIndex((g) => g.id === id)).sort((a, b) => a - b);
const first = (s: State, a: number, b: number) => {
  const step = swap(s, a, b, seeded(1))!.steps[0];
  return { ...step, cells: cellsOf(s, step.cleared) };
};
const row = (r: number) => Array.from({ length: 8 }, (_, i) => r * 8 + i);
const col = (c: number) => Array.from({ length: 8 }, (_, i) => i * 8 + c);
const sorted = (cells: number[]) => [...new Set(cells)].sort((a, b) => a - b);
const near = (cell: number, reach: number) =>
  Array.from({ length: 64 }, (_, i) => i).filter(
    (i) => Math.abs((i % 8) - (cell % 8)) <= reach && Math.abs(Math.floor(i / 8) - Math.floor(cell / 8)) <= reach,
  );

describe('forging power gems', () => {
  // Row 3 is cells 24-31; the missing gem comes up from row 4.
  const FOUR = at(put({ 24: 5, 25: 5, 26: 0, 27: 5, 34: 5 }));
  test('four in line make a fire gem where the gem was moved to', () => {
    const { state, steps } = swap(FOUR, 34, 26, seeded(1))!;
    const { made, cleared, blasts, gained } = steps[0];
    expect(made).toEqual([{ cell: 26, gem: { id: 64, color: 5, power: 'fire' }, from: expect.any(Array) }]);
    expect([...made[0].from].sort()).toEqual([...cleared].sort());
    expect(cleared).toHaveLength(4);
    expect(blasts).toEqual([]);
    expect(gained).toBe(40);
    // It stays on the board: nothing below it was cleared.
    expect(steps[0].board[26]).toEqual({ id: 64, color: 5, power: 'fire' });
    expect(new Set(state.board.map((g) => g.id)).size).toBe(64);
  });
  test('an upright four too', () => {
    const s = at(put({ 3: 5, 11: 5, 19: 0, 27: 5, 35: 0, 20: 5 }));
    expect(first(s, 20, 19).made).toMatchObject([{ cell: 19, gem: { power: 'fire' } }]);
  });
  test('an L or a T makes a lightning gem', () => {
    const corner = at(put({ 24: 5, 25: 5, 26: 0, 34: 5, 18: 5, 10: 5, 27: 0 }));
    // The five comes from below, so the corner is complete at 26.
    expect(first(corner, 34, 26).made).toMatchObject([{ cell: 26, gem: { color: 5, power: 'bolt' } }]);
    expect(first(corner, 34, 26).cells).toEqual([10, 18, 24, 25, 34]);
  });
  test('five in line make a rainbow crystal', () => {
    const five = at(put({ 24: 5, 25: 5, 26: 0, 27: 5, 28: 5, 34: 5 }));
    expect(first(five, 34, 26).made).toMatchObject([{ cell: 26, gem: { power: 'prism' } }]);
  });
  test('three make nothing', () => expect(first(at(READY), 2, 10).made).toEqual([]));
});

describe('power gems at work', () => {
  const LINE = at(put({ 24: 5, 25: 5, 26: 0, 34: 5 }));
  test('a fire gem in a line bursts everything around it', () => {
    const step = first(withPowers(LINE, { 25: 'fire' }), 34, 26);
    // 26 and 34 have traded places, so gem 34 is cleared at 26, and gem 26 at 34.
    expect(step.cells).toEqual(near(25, 1));
    expect(step.blasts).toMatchObject([{ cell: 25, kind: 'fire' }]);
    expect(step.gained).toBe(90);
  });
  test('a lightning gem clears its row and column', () => {
    const step = first(withPowers(LINE, { 25: 'bolt' }), 34, 26);
    expect(step.cells).toEqual(sorted([...row(3).filter((c) => c !== 26), 34, ...col(1)]));
    expect(step.blasts).toMatchObject([{ cell: 25, kind: 'bolt' }]);
  });
  test('one power gem sets off another', () => {
    const step = first(withPowers(LINE, { 25: 'bolt', 30: 'fire' }), 34, 26);
    expect(step.blasts.map((b) => b.kind)).toEqual(['bolt', 'fire']);
    expect(step.cells).toEqual(expect.arrayContaining(near(30, 1)));
  });
  test('a crystal swapped with a gem takes all gems of its colour, without any line', () => {
    const s = withPowers(at(STUCK), { 20: 'prism' });
    const color = STUCK[21];
    const step = first(s, 20, 21);
    expect(step.cells).toEqual(sorted([20, ...STUCK.flatMap((c, i) => (c === color && i !== 20 ? [i] : []))]));
    expect(step.blasts).toMatchObject([{ kind: 'prism' }]);
  });
  test('a crystal never lines up by its hidden colour', () => {
    expect(matches(withPowers(at(put({ 0: 5, 1: 5, 2: 5 })), { 1: 'prism' }).board)).toEqual([]);
  });
  test('a crystal hit by a blast takes the most common colour', () => {
    const step = first(withPowers(LINE, { 25: 'fire', 16: 'prism' }), 34, 26);
    expect(step.blasts.map((b) => b.kind)).toEqual(['fire', 'prism']);
    expect(step.cells.length).toBeGreaterThan(12);
  });
  test('a power gem and a plain one need a line', () => {
    expect(swap(withPowers(at(STUCK), { 20: 'fire' }), 20, 21, seeded(1))).toBeNull();
  });
});

describe('two power gems swapped', () => {
  const both = (a: Power, b: Power) => first(withPowers(at(STUCK), { 27: a, 28: b }), 27, 28);
  test('fire and fire: a big burst', () => expect(both('fire', 'fire').cells).toEqual(near(28, 2)));
  test('lightning and lightning: row, column and both diagonals', () => {
    const { cells, blasts } = both('bolt', 'bolt');
    expect(blasts).toMatchObject([{ cell: 28, kind: 'star' }]);
    expect(cells).toEqual(expect.arrayContaining([...row(3), ...col(4), 1, 10, 19, 37, 46, 55, 7, 14, 21, 35, 42, 49, 56]));
    expect(cells).toHaveLength(28);
  });
  test('fire and lightning: three rows and three columns', () => {
    const { cells } = both('fire', 'bolt');
    expect(cells).toEqual(sorted([2, 3, 4].flatMap(row).concat([3, 4, 5].flatMap(col))));
  });
  test('crystal and fire: every gem of that colour bursts', () => {
    const { blasts } = both('prism', 'fire');
    expect(blasts[0].kind).toBe('prism');
    expect(blasts.filter((b) => b.kind === 'fire').length).toBeGreaterThan(8);
  });
  test('two crystals clear the board', () => expect(both('prism', 'prism').cells).toHaveLength(64));
});

test('a swap that only power gems allow counts as a swap, so the board is not mixed', () => {
  expect(allSwaps(withPowers(at(STUCK), { 0: 'prism' }).board)).toHaveLength(2);
  expect(allSwaps(withPowers(at(STUCK), { 0: 'fire', 1: 'bolt' }).board)).toHaveLength(1);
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
  const seen = new Set<Power>();
  const rng = seeded(9);
  for (let g = 0; g < 40; g++) {
    let s = { ...newLevel(30, rng), moves: 60 };
    while (s.moves > 0) {
      s = greedy(s, rng);
      expect(matches(s.board)).toEqual([]);
      expect(allSwaps(s.board).length).toBeGreaterThan(0);
      expect(new Set(s.board.map((x) => x.id)).size).toBe(64);
      s.board.forEach((x) => x.power && seen.add(x.power));
    }
  }
  expect(seen.size).toBe(3); // and power gems do turn up in ordinary play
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
  expect(isState(withPowers(s, { 5: 'fire', 6: 'prism' }))).toBe(true);
  expect(isState(JSON.parse(JSON.stringify(newLevel(30, seeded(1)))))).toBe(true);
  const gem = (change: object) => ({ ...s, board: [{ ...s.board[0], ...change }, ...s.board.slice(1)] });
  for (const bad of [
    null, {}, { ...s, level: 0 }, { ...s, level: 31 }, { ...s, score: -1 }, { ...s, moves: 0 }, { ...s, moves: 999 },
    { ...s, board: s.board.slice(1) }, { ...s, board: 'x' }, { ...s, nextId: 3 },
    gem({ color: 6 }), gem({ power: 'ice' }), gem({ id: 1 }), { ...s, board: [null, ...s.board.slice(1)] }, at(STUCK),
  ]) {
    expect(isState(bad)).toBe(false);
  }
});
