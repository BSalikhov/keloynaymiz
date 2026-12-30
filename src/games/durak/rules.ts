// Durak with throwing in and passing on, 36 cards, 2-5 seats. A card is suit * 9 + rank; rank 0 is a six, 8 an ace.
import type { Rng } from '@/shared/rng';

export type Card = number;
export type Pair = { attack: Card; beat: Card | null };
export type Action =
  | { type: 'attack'; card: Card }
  | { type: 'beat'; card: Card; on?: Card } // `on`: which attacking card; by default the first it can beat
  | { type: 'passOn'; card: Card }
  | { type: 'take' }
  | { type: 'pass' };

type Shared = {
  trumpCard: Card;
  table: Pair[];
  attacker: number;
  defender: number;
  /** Who must act now. */
  turn: number;
  /** The defender has given up; the others may still add cards. */
  taking: boolean;
  passed: boolean[];
  /** Nothing has been beaten and put aside yet, so a round is held to five cards. */
  firstRound: boolean;
  /** Most attack cards allowed this round. */
  limit: number;
  discard: Card[];
  /** Cards each seat is known to hold, because everyone saw them picked up. */
  known: Card[][];
};

export type State = Shared & {
  hands: Card[][];
  /** Drawn from the end; the first card is the trump at the bottom. */
  deck: Card[];
  /** The round just finished, for showing. */
  last: { table: Pair[]; taken: boolean; defender: number } | null;
};

/** What one seat may know. */
export type View = Shared & { me: number; hand: Card[]; counts: number[]; deckCount: number };

export const MOST_PLAYERS = 5;
const HAND = 6;
const FIRST_LIMIT = 5;

export const suitOf = (card: Card) => Math.floor(card / 9);
export const rankOf = (card: Card) => card % 9;

export const beats = (card: Card, over: Card, trump: number) =>
  suitOf(card) === suitOf(over) ? rankOf(card) > rankOf(over) : suitOf(card) === trump;

export const isOut = (s: Pick<State, 'hands' | 'deck'>, seat: number) => s.deck.length === 0 && s.hands[seat].length === 0;

/** The next seat clockwise that is still in, not counting `from`. */
function nextWithCards(counts: number[], deckCount: number, from: number): number {
  const n = counts.length;
  for (let i = 1; i < n; i++) if (deckCount > 0 || counts[(from + i) % n] > 0) return (from + i) % n;
  return from;
}

const nextIn = (s: Pick<State, 'hands' | 'deck'>, from: number) =>
  nextWithCards(s.hands.map((h) => h.length), s.deck.length, from);

export function newGame(players: number, rng: Rng): State {
  const cards = Array.from({ length: 36 }, (_, i) => i);
  for (let i = 35; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const hands = Array.from({ length: players }, (_, p) => cards.slice(p * HAND, (p + 1) * HAND));
  const deck = cards.slice(players * HAND);
  const trump = suitOf(deck[0]);
  const trumps = hands.flat().filter((c) => suitOf(c) === trump);
  const lowest = Math.min(...trumps);
  const attacker = trumps.length ? hands.findIndex((h) => h.includes(lowest)) : Math.floor(rng() * players);
  return {
    hands,
    deck,
    trumpCard: deck[0],
    table: [],
    attacker,
    defender: (attacker + 1) % players,
    turn: attacker,
    taking: false,
    passed: hands.map(() => false),
    firstRound: true,
    limit: FIRST_LIMIT,
    discard: [],
    known: hands.map(() => []),
    last: null,
  };
}

export function viewOf(s: State, seat: number): View {
  const { hands, deck, last: _last, ...shared } = s;
  return { ...shared, me: seat, hand: hands[seat], counts: hands.map((h) => h.length), deckCount: deck.length };
}

/** Cards of `hand` that may be thrown in now. */
function throwable(s: Pick<Shared, 'table' | 'limit'>, hand: Card[]): Card[] {
  if (s.table.length >= s.limit) return [];
  if (s.table.length === 0) return hand;
  const ranks = new Set(s.table.flatMap((p) => (p.beat === null ? [rankOf(p.attack)] : [rankOf(p.attack), rankOf(p.beat)])));
  return hand.filter((c) => ranks.has(rankOf(c)));
}

/** Cards with which the defender may pass the whole attack on: the same rank, before anything is beaten. */
function passable(v: View): Card[] {
  const next = nextWithCards(v.counts, v.deckCount, v.me);
  const most = Math.min(v.firstRound ? FIRST_LIMIT : HAND, v.counts[next]);
  if (next === v.me || v.table.some((p) => p.beat !== null) || v.table.length + 1 > most) return [];
  return v.hand.filter((c) => rankOf(c) === rankOf(v.table[0].attack));
}

export function legalActions(v: View): Action[] {
  if (v.turn !== v.me || (v.deckCount === 0 && v.counts.filter((n) => n > 0).length < 2 && v.table.length === 0)) return [];
  if (v.me === v.defender) {
    const trump = suitOf(v.trumpCard);
    const open = v.table.filter((p) => p.beat === null);
    const beating = v.hand.filter((c) => open.some((p) => beats(c, p.attack, trump)));
    return [
      ...beating.map((card) => ({ type: 'beat' as const, card })),
      ...passable(v).map((card) => ({ type: 'passOn' as const, card })),
      { type: 'take' },
    ];
  }
  const list: Action[] = throwable(v, v.hand).map((card) => ({ type: 'attack', card }));
  return v.table.length ? [...list, { type: 'pass' }] : list;
}

/** Hands the turn to the next one who can throw in, or ends the round. */
function askRound(s: State): State {
  const n = s.hands.length;
  for (let i = 0; i < n; i++) {
    const seat = (s.attacker + i) % n;
    if (seat !== s.defender && !s.passed[seat] && throwable(s, s.hands[seat]).length) return { ...s, turn: seat };
  }
  return endRound(s);
}

function endRound(s: State): State {
  const n = s.hands.length;
  const { attacker, defender, taking, table } = s;
  const shown = table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat]));
  const hands = s.hands.map((h, seat) => (taking && seat === defender ? [...h, ...shown] : h.slice()));
  const known = s.known.map((k, seat) => (taking && seat === defender ? [...k, ...shown] : k));
  const deck = s.deck.slice();

  const others = Array.from({ length: n }, (_, i) => (attacker + i) % n).filter((seat) => seat !== defender);
  for (const seat of [...others, defender]) {
    while (deck.length && hands[seat].length < HAND) hands[seat].push(deck.pop()!);
  }

  const now = { hands, deck };
  const nextAttacker = taking || isOut(now, defender) ? nextIn(now, defender) : defender;
  const nextDefender = nextIn(now, nextAttacker);
  const discard = taking ? s.discard : [...s.discard, ...shown];
  const firstRound = discard.length === 0;
  return {
    ...s,
    hands,
    deck,
    known,
    table: [],
    attacker: nextAttacker,
    defender: nextDefender,
    turn: nextAttacker,
    taking: false,
    passed: hands.map(() => false),
    firstRound,
    limit: Math.min(firstRound ? FIRST_LIMIT : HAND, hands[nextDefender].length),
    discard,
    last: { table, taken: taking, defender },
  };
}

/** Plays a legal action for the seat whose turn it is. */
export function act(s: State, action: Action): State {
  const { turn } = s;
  if (action.type === 'pass') return askRound({ ...s, passed: s.passed.map((p, seat) => p || seat === turn) });
  if (action.type === 'take') return askRound({ ...s, taking: true, passed: s.passed.map(() => false) });

  const { card } = action;
  const without = (list: Card[][]) => list.map((h, seat) => (seat === turn ? h.filter((c) => c !== card) : h));
  const next = { ...s, hands: without(s.hands), known: without(s.known) };
  if (action.type === 'attack') {
    next.table = [...s.table, { attack: card, beat: null }];
    return s.taking ? askRound(next) : { ...next, turn: s.defender };
  }
  if (action.type === 'passOn') {
    const defender = nextIn(next, turn);
    return {
      ...next,
      table: [...s.table, { attack: card, beat: null }],
      attacker: turn,
      defender,
      turn: defender,
      limit: Math.min(s.firstRound ? FIRST_LIMIT : HAND, next.hands[defender].length),
    };
  }
  const on = action.type === 'beat' ? action.on : undefined;
  const target = s.table.findIndex(
    (p) => p.beat === null && beats(card, p.attack, suitOf(s.trumpCard)) && (on === undefined || p.attack === on),
  );
  next.table = s.table.map((p, i) => (i === target ? { ...p, beat: card } : p));
  if (next.table.some((p) => p.beat === null)) return next;
  return askRound({ ...next, passed: s.passed.map(() => false) });
}

/** The durak's seat, 'draw', or null while the game goes on. */
export function outcome(s: State): number | 'draw' | null {
  if (s.deck.length || s.table.length) return null;
  const left = s.hands.flatMap((h, seat) => (h.length ? [seat] : []));
  return left.length === 0 ? 'draw' : left.length === 1 ? left[0] : null;
}

export function isState(x: unknown): x is State {
  const s = x as State | null;
  if (typeof s !== 'object' || s === null || !Array.isArray(s.hands)) return false;
  const n = s.hands.length;
  const isCard = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 36;
  const areCards = (list: unknown) => Array.isArray(list) && list.every(isCard);
  const isSeat = (p: unknown) => Number.isInteger(p) && (p as number) >= 0 && (p as number) < n;
  const isTable = (t: unknown) =>
    Array.isArray(t) && t.every((p) => typeof p === 'object' && p !== null && isCard(p.attack) && (p.beat === null || isCard(p.beat)));
  if (n < 2 || n > MOST_PLAYERS || !s.hands.every(areCards) || !areCards(s.deck) || !areCards(s.discard) || !isTable(s.table)) return false;
  if (!isCard(s.trumpCard) || (s.deck.length > 0 && s.deck[0] !== s.trumpCard)) return false;
  if (![s.attacker, s.defender, s.turn].every(isSeat) || s.attacker === s.defender) return false;
  if (typeof s.taking !== 'boolean' || typeof s.firstRound !== 'boolean') return false;
  if (!Number.isInteger(s.limit) || s.limit < 1 || s.limit > HAND) return false;
  if (!Array.isArray(s.passed) || s.passed.length !== n || !s.passed.every((p) => typeof p === 'boolean')) return false;
  if (!Array.isArray(s.known) || s.known.length !== n || !s.known.every((k, i) => areCards(k) && k.every((c) => s.hands[i].includes(c)))) return false;
  if (s.last !== null && !(typeof s.last === 'object' && isTable(s.last.table) && isSeat(s.last.defender) && typeof s.last.taken === 'boolean')) return false;
  const all = [...s.hands.flat(), ...s.deck, ...s.discard, ...s.table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat]))];
  if (all.length !== 36 || new Set(all).size !== 36) return false;
  return legalActions(viewOf(s, s.turn)).length > 0 || outcome(s) !== null;
}
