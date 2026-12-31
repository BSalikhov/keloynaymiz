// Durak with throwing in and passing on, 36 cards, 2-6 seats. A card is suit * 9 + rank; rank 0 is a six, 8 an ace.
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
  /** Whom the game waits for. The attackers may act on others' turns too: see `legalActions`. */
  turn: number;
  /** The one who started the round has said "done", so the other attackers may throw in as well. */
  open?: boolean; // missing in games saved before this rule
  /** Whether a defender may pass the attack on. */
  passing?: boolean; // missing in games saved before it could be switched off, when it always was allowed
  /** Whether only the defender's two neighbours attack, or everyone. */
  neighbours?: boolean; // missing in older games, which go on with neighbours only
  /** The defender has given up; the others may still add cards. */
  taking: boolean;
  /** Who has nothing more to add for now. */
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
  /** Drawn from the end; the first card is the trump at the bottom. With six players there is none from the start. */
  deck: Card[];
  /** The round just finished, for showing. */
  last: { table: Pair[]; taken: boolean; defender: number } | null;
};

/** What one seat may know. */
export type View = Shared & { me: number; hand: Card[]; counts: number[]; deckCount: number };

export const MOST_PLAYERS = 6;
const HAND = 6;
const FIRST_LIMIT = 5;

export const suitOf = (card: Card) => Math.floor(card / 9);
export const rankOf = (card: Card) => card % 9;

export const beats = (card: Card, over: Card, trump: number) =>
  suitOf(card) === suitOf(over) ? rankOf(card) > rankOf(over) : suitOf(card) === trump;

export const isOut = (s: Pick<State, 'hands' | 'deck'>, seat: number) => s.deck.length === 0 && s.hands[seat].length === 0;

/** The nearest seat that is still in, not counting `from`: clockwise, or the other way with a step of -1. */
function nextWithCards(counts: number[], deckCount: number, from: number, step: 1 | -1 = 1): number {
  const n = counts.length;
  for (let i = 1; i < n; i++) {
    const seat = (from + i * step + n) % n;
    if (deckCount > 0 || counts[seat] > 0) return seat;
  }
  return from;
}

const nextIn = (s: Pick<State, 'hands' | 'deck'>, from: number) =>
  nextWithCards(s.hands.map((h) => h.length), s.deck.length, from);

export type Options = { passing?: boolean; neighbours?: boolean };

export function newGame(players: number, rng: Rng, { passing = true, neighbours = true }: Options = {}): State {
  const cards = Array.from({ length: 36 }, (_, i) => i);
  for (let i = 35; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const hands = Array.from({ length: players }, (_, p) => cards.slice(p * HAND, (p + 1) * HAND));
  const deck = cards.slice(players * HAND);
  // With no deck left, one of the dealt cards is shown to everyone and sets trumps.
  const shown = deck.length ? null : cards[Math.floor(rng() * cards.length)];
  const trumpCard = shown ?? deck[0];
  const trump = suitOf(trumpCard);
  const trumps = hands.flat().filter((c) => suitOf(c) === trump);
  const lowest = Math.min(...trumps);
  const attacker = trumps.length ? hands.findIndex((h) => h.includes(lowest)) : Math.floor(rng() * players);
  return {
    hands,
    deck,
    trumpCard,
    table: [],
    attacker,
    defender: (attacker + 1) % players,
    turn: attacker,
    open: false,
    passing,
    neighbours,
    taking: false,
    passed: hands.map(() => false),
    firstRound: true,
    limit: FIRST_LIMIT,
    discard: [],
    known: hands.map((h) => (shown !== null && h.includes(shown) ? [shown] : [])),
    last: null,
  };
}

export function viewOf(s: State, seat: number): View {
  const { hands, deck, last: _last, ...shared } = s;
  return { ...shared, me: seat, hand: hands[seat], counts: hands.map((h) => h.length), deckCount: deck.length };
}

export const cardsOf = (table: Pair[]) => table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat]));

/** Who attacks: the defender's two neighbours, or everyone. The one who started the round, if still in, comes first. */
function attackersOf(s: Pick<Shared, 'attacker' | 'defender' | 'neighbours'>, counts: number[], deckCount: number): number[] {
  if (s.neighbours === false) {
    const clockwise = counts.map((_, i) => (s.attacker + i) % counts.length);
    return clockwise.filter((seat) => seat !== s.defender && (deckCount > 0 || counts[seat] > 0));
  }
  const sides = ([-1, 1] as const).map((step) => nextWithCards(counts, deckCount, s.defender, step));
  return [...new Set(sides)].filter((seat) => seat !== s.defender).sort((a, b) => Number(b === s.attacker) - Number(a === s.attacker));
}

/** The seats that may throw in at this point of the round: the starter alone until that one is done or out. */
export function throwersOf(v: Pick<View, keyof Shared | 'counts' | 'deckCount'>): number[] {
  if (v.table.length === 0) return [v.attacker];
  const all = attackersOf(v, v.counts, v.deckCount);
  const waits = all.includes(v.attacker) && !v.open && (v.turn === v.attacker || v.turn === v.defender);
  return waits ? [v.attacker] : all;
}

/** The part a player has in the round right now; null for one who only watches. */
export type Stance = 'attacks' | 'waits' | 'done' | 'defends' | 'takes' | null;

export function stanceOf(v: Omit<View, 'me' | 'hand'>, seat: number): Stance {
  if (seat === v.defender) return v.taking ? 'takes' : 'defends';
  if (!attackersOf(v, v.counts, v.deckCount).includes(seat)) return null;
  if (v.passed[seat]) return 'done';
  return throwersOf(v).includes(seat) ? 'attacks' : 'waits';
}

/** Cards of `hand` that may be thrown in now. */
function throwable(s: Pick<Shared, 'table' | 'limit'>, hand: Card[]): Card[] {
  if (s.table.length >= s.limit) return [];
  if (s.table.length === 0) return hand;
  const ranks = new Set(cardsOf(s.table).map(rankOf));
  return hand.filter((c) => ranks.has(rankOf(c)));
}

/** Cards with which the defender may pass the whole attack on: the same rank, before anything is beaten. */
function passable(v: View): Card[] {
  if (v.passing === false) return [];
  const next = nextWithCards(v.counts, v.deckCount, v.me);
  const most = Math.min(v.firstRound ? FIRST_LIMIT : HAND, v.counts[next]);
  if (next === v.me || v.table.some((p) => p.beat !== null) || v.table.length + 1 > most) return [];
  return v.hand.filter((c) => rankOf(c) === rankOf(v.table[0].attack));
}

/** What this seat may do now. While the defender thinks, attackers may throw in as well. */
export function legalActions(v: View): Action[] {
  if (v.deckCount === 0 && v.counts.filter((n) => n > 0).length < 2 && v.table.length === 0) return [];
  if (v.me === v.defender) {
    const open = v.table.filter((p) => p.beat === null);
    if (v.taking || !open.length) return [];
    const trump = suitOf(v.trumpCard);
    const beating = v.hand.filter((c) => open.some((p) => beats(c, p.attack, trump)));
    return [
      ...beating.map((card) => ({ type: 'beat' as const, card })),
      ...passable(v).map((card) => ({ type: 'passOn' as const, card })),
      { type: 'take' },
    ];
  }
  if (v.passed[v.me] || !throwersOf(v).includes(v.me)) return [];
  const list: Action[] = throwable(v, v.hand).map((card) => ({ type: 'attack', card }));
  return v.table.length ? [...list, { type: 'pass' }] : list;
}

/**
 * Finds whom the game waits for now, or ends the round. Every attacker has to say "done", also with
 * nothing that fits: nobody is skipped, so nobody wonders why the others went on.
 */
function settle(s: State): State {
  if (!s.taking && s.table.some((p) => p.beat === null)) return { ...s, turn: s.defender };
  const attackers = attackersOf(s, s.hands.map((h) => h.length), s.deck.length);
  const next = attackers.find((seat) => !s.passed[seat]);
  if (next === undefined) return endRound(s);
  return { ...s, turn: next, open: s.open || next !== s.attacker };
}

function endRound(s: State): State {
  const n = s.hands.length;
  const { attacker, defender, taking, table } = s;
  const shown = cardsOf(table);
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
    open: false,
    taking: false,
    passed: hands.map(() => false),
    firstRound,
    limit: Math.min(firstRound ? FIRST_LIMIT : HAND, hands[nextDefender].length),
    discard,
    last: { table, taken: taking, defender },
  };
}

/** Plays a legal action for a seat; by default the one the game waits for. */
export function act(s: State, action: Action, seat = s.turn): State {
  if (action.type === 'pass') {
    return settle({ ...s, open: s.open || seat === s.attacker, passed: s.passed.map((p, i) => p || i === seat) });
  }
  const nobody = s.passed.map(() => false);
  if (action.type === 'take') return settle({ ...s, taking: true, passed: nobody });

  const { card } = action;
  const without = (list: Card[][]) => list.map((h, i) => (i === seat ? h.filter((c) => c !== card) : h));
  const next = { ...s, hands: without(s.hands), known: without(s.known) };
  if (action.type === 'attack') {
    next.table = [...s.table, { attack: card, beat: null }];
    return settle(next);
  }
  if (action.type === 'passOn') {
    const defender = nextIn(next, seat);
    return {
      ...next,
      table: [...s.table, { attack: card, beat: null }],
      attacker: seat,
      defender,
      turn: defender,
      open: false,
      passed: nobody,
      limit: Math.min(s.firstRound ? FIRST_LIMIT : HAND, next.hands[defender].length),
    };
  }
  const { on } = action;
  const target = s.table.findIndex(
    (p) => p.beat === null && beats(card, p.attack, suitOf(s.trumpCard)) && (on === undefined || p.attack === on),
  );
  next.table = s.table.map((p, i) => (i === target ? { ...p, beat: card } : p));
  // A new rank gives those who were done something to think about; more of the same does not.
  const isNew = !cardsOf(s.table).some((c) => rankOf(c) === rankOf(card));
  return settle(isNew ? { ...next, passed: nobody } : next);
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
  if (![s.open, s.passing, s.neighbours].every((x) => x === undefined || typeof x === 'boolean')) return false;
  if (!Number.isInteger(s.limit) || s.limit < 1 || s.limit > HAND) return false;
  if (!Array.isArray(s.passed) || s.passed.length !== n || !s.passed.every((p) => typeof p === 'boolean')) return false;
  if (!Array.isArray(s.known) || s.known.length !== n || !s.known.every((k, i) => areCards(k) && k.every((c) => s.hands[i].includes(c)))) return false;
  if (s.last !== null && !(typeof s.last === 'object' && isTable(s.last.table) && isSeat(s.last.defender) && typeof s.last.taken === 'boolean')) return false;
  const all = [...s.hands.flat(), ...s.deck, ...s.discard, ...cardsOf(s.table)];
  if (all.length !== 36 || new Set(all).size !== 36) return false;
  return legalActions(viewOf(s, s.turn)).length > 0 || outcome(s) !== null;
}
