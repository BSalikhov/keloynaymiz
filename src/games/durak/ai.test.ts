import { seeded } from '@/shared/testing';

import { chooseAction, imagine, type Level } from './ai';
import { act, isState, legalActions, newGame, outcome, viewOf } from './rules';
import { card, deal } from './testing';

/** A clock that jumps at every look, so "hard" thinks briefly and always the same amount. */
function fastClock() {
  let ms = 0;
  return () => (ms += 20);
}
const levels: Level[] = ['easy', 'medium', 'hard'];

test.each(levels)('%s always plays a legal card, with two to six players', (level) => {
  for (let g = 0; g < 10; g++) {
    const rng = seeded(g);
    let s = newGame(2 + (g % 5), rng);
    while (outcome(s) === null) {
      const view = viewOf(s, s.turn);
      const action = chooseAction(view, level, rng, fastClock());
      expect(legalActions(view)).toContainEqual(action);
      s = act(s, action);
    }
  }
});

test.each(levels)('%s decides from its view alone', (level) => {
  // The same view must give the same choice, whatever the hidden cards are; the type allows nothing else.
  const s = newGame(3, seeded(8));
  const view = JSON.parse(JSON.stringify(viewOf(s, s.turn)));
  expect(Object.keys(view)).not.toEqual(expect.arrayContaining(['hands']));
  expect(Object.keys(view)).not.toEqual(expect.arrayContaining(['deck']));
  expect(chooseAction(view, level, seeded(1), fastClock())).toEqual(chooseAction(viewOf(s, s.turn), level, seeded(1), fastClock()));
});

test('an imagined deal fits everything the view shows', () => {
  for (let g = 0; g < 60; g++) {
    const rng = seeded(g);
    let s = newGame(2 + (g % 5), rng);
    for (let n = 0; n < 40 && outcome(s) === null; n++) {
      const view = viewOf(s, s.turn);
      const guess = imagine(view, rng);
      expect(isState(guess)).toBe(true);
      expect(viewOf(guess, view.me)).toEqual(view);
      const list = legalActions(view);
      s = act(s, list[Math.floor(rng() * list.length)]);
    }
  }
});

test.each(['medium', 'hard'] as Level[])('%s beats cheaply and keeps its trumps', (level) => {
  const s = act(deal(['h6 c9 cJ', 'h7 hA sA dK', 'd8 d9 d10'], 's6 c6 c7 c8 d6 d7'), { type: 'attack', card: card('h6') });
  expect(chooseAction(viewOf(s, 1), level, seeded(2), fastClock())).toEqual({ type: 'beat', card: card('h7') });
});

test('medium passes a low card on', () => {
  const s = act(deal(['h6 c9 cJ dQ', 'd6 hA cA dK', 'd8 d9 d10 hJ'], 's6 c6 c7 c8 d7 h7'), { type: 'attack', card: card('h6') });
  expect(chooseAction(viewOf(s, 1), 'medium', seeded(2))).toEqual({ type: 'passOn', card: card('d6') });
});

test('hard finds the win when only two are left and the deck is empty', () => {
  // Leading the ace, which cannot be beaten, then the six wins; leading the six loses.
  const s = deal(['hA h6', 'h7 d8'], '');
  expect(chooseAction(viewOf(s, 0), 'hard', seeded(1), fastClock())).toEqual({ type: 'attack', card: card('hA') });
});

test.each(levels)('%s decides about throwing in while somebody else thinks', (level) => {
  const s = act(deal(['h6 d6 cA cK', 'h9 d9 dK dQ', 'c6 c9 c8'], 's8 c10 sJ sQ sK sA'), { type: 'attack', card: card('h6') });
  for (let i = 0; i < 5; i++) expect(legalActions(viewOf(s, 0))).toContainEqual(chooseAction(viewOf(s, 0), level, seeded(i), fastClock()));
  expect(chooseAction(viewOf(s, 0), 'medium', seeded(1))).toEqual({ type: 'attack', card: card('d6') });
});

test('hard can be told to hurry', () => {
  const s = newGame(6, seeded(4));
  const start = Date.now();
  chooseAction(viewOf(s, s.turn), 'hard', Math.random, Date.now, 60);
  expect(Date.now() - start).toBeLessThan(250);
});

test('hard answers within 700 ms', () => {
  for (const players of [2, 3, 4, 5, 6]) {
    const s = newGame(players, seeded(players));
    const start = Date.now();
    chooseAction(viewOf(s, s.turn), 'hard', Math.random);
    expect(Date.now() - start).toBeLessThan(700);
  }
});
