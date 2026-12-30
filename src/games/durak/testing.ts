import { type State } from './rules';

const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** A card by name: suit s h d c, then rank. card('s6'), card('hA'). */
export const card = (name: string) => 'shdc'.indexOf(name[0]) * 9 + RANKS.indexOf(name.slice(1));
export const cards = (names: string) => names.split(' ').filter(Boolean).map(card);

/**
 * A round about to start: seat 0 attacks seat 1. Hands and deck by name; the first deck card is the
 * trump at the bottom, the last is drawn first. With no deck, spades are trumps. Unnamed cards are discarded.
 */
export function deal(hands: string[], deck = '', more: Partial<State> = {}): State {
  const all = hands.map(cards);
  const rest = cards(deck);
  const used = new Set([...all.flat(), ...rest]);
  const trumpCard = rest[0] ?? card('s6');
  return {
    hands: all,
    deck: rest,
    trumpCard,
    table: [],
    attacker: 0,
    defender: 1,
    turn: 0,
    taking: false,
    passed: hands.map(() => false),
    firstRound: false,
    limit: Math.min(6, all[1].length),
    discard: Array.from({ length: 36 }, (_, c) => c).filter((c) => !used.has(c)),
    known: hands.map(() => []),
    last: null,
    ...more,
  };
}
