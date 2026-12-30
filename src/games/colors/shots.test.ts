import { seeded } from '@/shared/testing';

import { allSwaps, newLevel, outcome, swap, type State } from './rules';
import { dealt, refused, shotsFor } from './shots';
import { SHOW_MS, outlineOf, showFor } from './show';
import { at, put, STUCK, withPowers } from './testing';

const played = (s: State, a: number, b: number) => {
  const { state, steps, shuffled } = swap(s, a, b, seeded(1))!;
  return shotsFor(s, a, b, steps, state, shuffled);
};

test('each link of a chain rings higher, up to the top of the scale', () => {
  for (let seed = 0, longest = 0; longest < 4; seed++) {
    const rng = seeded(seed);
    let s = newLevel(30, rng);
    while (outcome(s) === null) {
      const [a, b] = allSwaps(s.board)[0];
      const move = swap(s, a, b, rng)!;
      const rung = shotsFor(s, a, b, move.steps, move.state, move.shuffled).flatMap((x) => x.cues.filter((c) => c.startsWith('chime')));
      expect(rung).toEqual(move.steps.map((_, i) => `chime${Math.min(i + 1, 6)}`));
      longest = Math.max(longest, rung.length);
      s = move.state;
    }
  }
});

test('every kind of blast has its own sound', () => {
  const cues = (a: 'fire' | 'bolt' | 'prism', b: 'fire' | 'bolt' | 'prism') => played(withPowers(at(STUCK), { 27: a, 28: b }), 27, 28)[1].cues;
  expect(cues('fire', 'fire')).toContain('fire');
  expect(cues('bolt', 'bolt')).toContain('bolt');
  expect(cues('fire', 'bolt')).toEqual(expect.arrayContaining(['fire', 'bolt']));
  expect(cues('prism', 'prism')).toContain('prism');
});

test('making a power gem is heard, and gems are heard landing', () => {
  const shots = played(at(put({ 24: 5, 25: 5, 26: 0, 27: 5, 34: 5 })), 34, 26);
  expect(shots[1].cues).toContain('forge');
  expect(shots[2].lands).toBe(true);
});

test('a refused swap goes there and back, and both gems shake', () => {
  const s = at(STUCK);
  const shots = refused(s, 20, 21);
  expect(shots.map((x) => x.board[20].id)).toEqual([21, 20]);
  expect(shots[1].cues).toEqual(['refuse']);
  expect(shots[1].wiggle?.ids.sort()).toEqual([20, 21]);
  expect(shots.every((x) => x.score === s.score)).toBe(true);
});

test('at the start every gem comes from above the board', () => {
  const [shot] = dealt(newLevel(1, seeded(1)));
  expect(Object.keys(shot.enter)).toHaveLength(64);
  for (const row of Object.values(shot.enter)) expect(row).toBeLessThan(0);
});

describe('fireworks', () => {
  test('more stars, a bigger show; it always ends in time', () => {
    const [one, two, three] = [1, 2, 3].map(showFor);
    expect(one.length).toBeLessThan(two.length);
    expect(two.length).toBeLessThan(three.length);
    for (const show of [one, two, three]) {
      for (const shell of show) {
        expect(shell.x).toBeGreaterThan(0.1);
        expect(shell.x).toBeLessThan(0.9);
        // The whole shape stays on the board.
        const top = Math.min(...outlineOf(shell.color, 24).map(([, y]) => y)) * (shell.big ? 0.27 : 0.19);
        expect(shell.y + top).toBeGreaterThan(0.03);
        expect(shell.at).toBeLessThan(SHOW_MS[show.length] - 1000);
      }
      expect(show.map((s) => s.at)).toEqual(show.map((s) => s.at).sort((a, b) => a - b));
    }
    expect(new Set(three.map((s) => s.color)).size).toBe(6); // every stone has its turn
  });

  test('each shell opens in the outline of its stone', () => {
    const shapes = [0, 1, 2, 3, 4, 5].map((c) => outlineOf(c, 24));
    for (const points of shapes) {
      expect(points).toHaveLength(24);
      for (const [x, y] of points) expect(Math.hypot(x, y)).toBeLessThanOrEqual(1.3);
    }
    expect(new Set(shapes.map((p) => JSON.stringify(p))).size).toBe(6);
    // A round one is round, a square one is not.
    const reach = (c: number) => shapes[c].map(([x, y]) => Math.hypot(x, y));
    expect(Math.max(...reach(0)) - Math.min(...reach(0))).toBeLessThan(0.01);
    expect(Math.max(...reach(1)) - Math.min(...reach(1))).toBeGreaterThan(0.2);
  });
});
