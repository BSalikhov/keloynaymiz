import { seeded } from '@/shared/testing';

import { chooseMove } from './ai';
import { applyMove, legalMoves, newGame, result, type Side } from './rules';
import type { Level } from '../duel/mode';
import { fastClock, pos } from './testing';

const levels: Level[] = ['easy', 'medium', 'hard'];

test.each(levels)('%s always plays a legal move', (level) => {
  const rng = seeded(1);
  for (let g = 0; g < 20; g++) {
    let s = newGame();
    const ai: Side = g % 2 ? 'w' : 'b';
    while (result(s) === null) {
      const list = legalMoves(s);
      const m = s.turn === ai ? chooseMove(s, level, rng, fastClock()) : list[Math.floor(rng() * list.length)];
      expect(list).toContainEqual(m);
      s = applyMove(s, m);
    }
  }
});

test.each(['medium', 'hard'] as Level[])('%s takes a win in one', (level) => {
  // a3-b4 blocks the last black man for good.
  const s = pos('w', 'a3 c3', 'a5');
  const m = chooseMove(s, level, seeded(2), fastClock());
  expect(result(applyMove(s, m))).toBe('w');
});

test.each(['medium', 'hard'] as Level[])('%s does not give a piece away', (level) => {
  // c3-d4 and g3-f4 would hand a man to e5; the others are safe.
  for (let i = 0; i < 10; i++) {
    const s = pos('w', 'c3 a1 h2', 'e5 h8');
    const m = chooseMove(s, level, seeded(i), fastClock());
    expect(legalMoves(applyMove(s, m)).every((r) => r.captured.length === 0)).toBe(true);
  }
});

test('hard answers within 900 ms', () => {
  for (const s of [newGame(), pos('w', 'Ka1 Kc1 Ke1', 'Kb8 Kd8 Kh8')]) {
    const start = Date.now();
    chooseMove(s, 'hard', Math.random);
    expect(Date.now() - start).toBeLessThan(900);
  }
});
