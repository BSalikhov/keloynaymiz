import { seeded } from '@/shared/testing';

import { LEVELS } from './levels';
import { newLevel, outcome } from './rules';
import { greedy } from './testing';

test('there are 30 levels, and they get harder', () => {
  expect(LEVELS).toHaveLength(30);
  const perMove = LEVELS.map((l) => l.target / l.moves);
  expect(perMove[29]).toBeGreaterThan(perMove[0] * 1.4);
  for (const l of LEVELS) expect(l.target % 50).toBe(0);
});

test('every level can be won, the first ones easily', () => {
  const GAMES = 60;
  const rate = LEVELS.map((_, i) => {
    let won = 0;
    for (let g = 0; g < GAMES; g++) {
      const rng = seeded(i * 1000 + g);
      let s = newLevel(i + 1, rng);
      while (outcome(s) === null) s = greedy(s, rng);
      if (outcome(s)! > 0) won++;
    }
    return won / GAMES;
  });
  expect(rate[0]).toBeGreaterThanOrEqual(0.95);
  expect(Math.min(...rate)).toBeGreaterThanOrEqual(0.3);
});
