import { seeded } from '@/shared/testing';

import { chooseMove } from './ai';
import { applyMove, newGame, result, type Side } from './rules';
import { fastClock } from './testing';

test('hard clearly beats easy', () => {
  const rng = seeded(3);
  let won = 0;
  let lost = 0;
  for (let g = 0; g < 20; g++) {
    const hard: Side = g % 2 ? 'w' : 'b';
    let s = newGame();
    while (result(s) === null) s = applyMove(s, chooseMove(s, s.turn === hard ? 'hard' : 'easy', rng, fastClock()));
    if (result(s) === hard) won++;
    else if (result(s) !== 'draw') lost++;
  }
  expect(won).toBeGreaterThanOrEqual(16);
  expect(lost).toBeLessThanOrEqual(1);
});
