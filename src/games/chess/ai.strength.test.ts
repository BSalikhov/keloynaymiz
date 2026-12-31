import { seeded } from '@/shared/testing';

import type { Level, Side } from '../duel/mode';
import { chooseMove } from './ai';
import { applyMove, newGame, result } from './rules';
import { fastClock } from './testing';

/** Games between two levels; a game that goes on for very long counts as a draw. */
function match(better: Level, worse: Level, games: number) {
  const rng = seeded(3);
  const score = { won: 0, lost: 0 };
  for (let g = 0; g < games; g++) {
    const side: Side = g % 2 ? 'w' : 'b';
    let s = newGame();
    for (let n = 0; n < 200 && result(s) === null; n++) {
      s = applyMove(s, chooseMove(s, s.turn === side ? better : worse, rng, fastClock(60)));
    }
    if (result(s) === side) score.won++;
    else if (result(s) === 'w' || result(s) === 'b') score.lost++;
  }
  return score;
}

test('medium beats easy', () => {
  const { won, lost } = match('medium', 'easy', 8);
  expect(won).toBeGreaterThanOrEqual(5);
  expect(lost).toBeLessThanOrEqual(1);
});

test('hard beats medium', () => {
  const { won, lost } = match('hard', 'medium', 6);
  expect(won).toBeGreaterThanOrEqual(4);
  expect(lost).toBeLessThanOrEqual(1);
});
