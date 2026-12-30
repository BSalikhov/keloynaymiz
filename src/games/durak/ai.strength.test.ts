import { seeded } from '@/shared/testing';

import { chooseAction, type Level } from './ai';
import { act, newGame, outcome, viewOf } from './rules';

/** How often `strong` leaves `weak` as the durak, one against one; draws are left out. */
function winRate(strong: Level, weak: Level, games: number): number {
  let won = 0;
  let lost = 0;
  for (let g = 0; g < games; g++) {
    const rng = seeded(g);
    const seat = g % 2;
    let ms = 0;
    let s = newGame(2, rng);
    while (outcome(s) === null) {
      s = act(s, chooseAction(viewOf(s, s.turn), s.turn === seat ? strong : weak, rng, () => (ms += 20)));
    }
    if (outcome(s) === 1 - seat) won++;
    else if (outcome(s) === seat) lost++;
  }
  return won / (won + lost);
}

test('medium beats easy', () => expect(winRate('medium', 'easy', 300)).toBeGreaterThan(0.65));
test('hard beats medium', () => expect(winRate('hard', 'medium', 60)).toBeGreaterThan(0.65));
