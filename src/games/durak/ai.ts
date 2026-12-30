import type { Level } from '@/shared/friends/party';
import type { Rng } from '@/shared/rng';

import { act, legalActions, outcome, rankOf, suitOf, viewOf, type Action, type Card, type State, type View } from './rules';

export type { Level };

const HARD_MS = 400; // how long "hard" thinks at most
const EASY_RANDOM = 0.35;
const MAX_TURNS = 400; // give up on an imagined game that drags on

const worth = (card: Card, trump: number) => rankOf(card) + (suitOf(card) === trump ? 9 : 0);

/** Plain good habits: lead low, beat cheaply, hold trumps back while there is a deck. */
function sensible(v: View): Action {
  const trump = suitOf(v.trumpCard);
  const legal = legalActions(v);
  const cost = (a: Action) => ('card' in a ? worth(a.card, trump) : Infinity);
  // Passing on an ordinary card costs little and moves the trouble along.
  const onward = legal.filter((a) => a.type === 'passOn' && cost(a) < 9);
  if (onward.length) return onward[0];
  const cheapest = legal.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  if (!('card' in cheapest)) return cheapest;
  const price = cost(cheapest);

  if (cheapest.type === 'beat' || cheapest.type === 'passOn') {
    // Early on, a good trump is worth more than a few cards picked up.
    const dear = v.deckCount > 4 && price >= 12 && v.table.length < 3;
    return dear ? { type: 'take' } : cheapest;
  }
  if (v.table.length === 0) {
    // Of equally low cards, lead one of a pair.
    const pairs = (c: Card) => v.hand.filter((x) => rankOf(x) === rankOf(c)).length;
    const low = legal.filter((a) => cost(a) <= price + 1) as { type: 'attack'; card: Card }[];
    return low.reduce((a, b) => (pairs(b.card) > pairs(a.card) ? b : a));
  }
  // Throwing in: get rid of low cards, but do not hand good ones to someone who is taking.
  const limit = v.deckCount === 0 ? (v.taking ? 9 : 18) : v.taking ? 5 : 7;
  return price < limit ? cheapest : { type: 'pass' };
}

/** A full deal that fits everything the view shows; the rest is chance. */
export function imagine(v: View, rng: Rng): State {
  const seen = new Set<Card>([...v.hand, ...v.discard, ...v.known.flat(), ...v.table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat]))]);
  if (v.deckCount > 0) seen.add(v.trumpCard);
  const hidden = Array.from({ length: 36 }, (_, c) => c).filter((c) => !seen.has(c));
  for (let i = hidden.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
  }
  const hands = v.counts.map((count, seat) =>
    seat === v.me ? v.hand : [...v.known[seat], ...hidden.splice(0, count - v.known[seat].length)],
  );
  const { me: _me, hand: _hand, counts: _counts, deckCount, ...shared } = v;
  return { ...shared, hands, deck: deckCount > 0 ? [v.trumpCard, ...hidden] : [], last: null };
}

/** Plays an imagined game to its end: 1 if `me` gets away, 0 if `me` is the durak. */
function playOut(start: State, me: number): number {
  let s = start;
  for (let n = 0; n < MAX_TURNS; n++) {
    const end = outcome(s);
    if (end !== null) return end === 'draw' ? 0.6 : end === me ? 0 : 1;
    s = act(s, sensible(viewOf(s, s.turn)));
  }
  return 0.5;
}

/** Tries every legal action in many imagined deals and keeps the one that ends best. */
function careful(v: View, rng: Rng, now: () => number, ms: number): Action {
  const legal = legalActions(v);
  const usual = sensible(v);
  const totals = legal.map(() => 0);
  const deadline = now() + ms;
  let rounds = 0;
  do {
    const guess = imagine(v, rng);
    legal.forEach((a, i) => (totals[i] += playOut(act(guess, a, v.me), v.me)));
    rounds++;
  } while (now() < deadline);
  // Lean towards the usual play, less so the more deals were tried: a few alone say little.
  const lean = 0.6 / Math.sqrt(rounds);
  const score = (i: number) => totals[i] / rounds + (JSON.stringify(legal[i]) === JSON.stringify(usual) ? lean : 0);
  return legal[legal.reduce((best, _, i) => (score(i) > score(best) ? i : best), 0)];
}

/** Chooses for the seat whose view this is. It must have something it may do. */
export function chooseAction(v: View, level: Level, rng: Rng, now: () => number = Date.now, ms = HARD_MS): Action {
  const legal = legalActions(v);
  if (legal.length === 1) return legal[0];
  if (level === 'hard') return careful(v, rng, now, ms);
  if (level === 'easy' && rng() < EASY_RANDOM) return legal[Math.floor(rng() * legal.length)];
  return sensible(v);
}
