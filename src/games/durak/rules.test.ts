import { seeded } from '@/shared/testing';

import { act, isOut, stanceOf, isState, legalActions, newGame, outcome, suitOf, viewOf, type Action, type State } from './rules';
import { card, cards, deal } from './testing';

const attack = (name: string): Action => ({ type: 'attack', card: card(name) });
const beat = (name: string): Action => ({ type: 'beat', card: card(name) });
const passOn = (name: string): Action => ({ type: 'passOn', card: card(name) });
const TAKE: Action = { type: 'take' };
const PASS: Action = { type: 'pass' };

const play = (s: State, ...actions: Action[]) =>
  actions.reduce((state, a) => {
    expect(legalActions(viewOf(state, state.turn))).toContainEqual(a);
    return act(state, a);
  }, s);
const legal = (s: State) => legalActions(viewOf(s, s.turn));
const allCards = (s: State) =>
  [...s.hands.flat(), ...s.deck, ...s.discard, ...s.table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat]))].sort((a, b) => a - b);
const DECK = Array.from({ length: 36 }, (_, i) => i);
const sorted = (list: number[]) => [...list].sort((a, b) => a - b);

describe('the deal', () => {
  test.each([2, 3, 4, 5])('%i players get six cards each; the bottom card sets trumps', (players) => {
    const s = newGame(players, seeded(players));
    expect(s.hands.map((h) => h.length)).toEqual(Array(players).fill(6));
    expect(s.deck).toHaveLength(36 - 6 * players);
    expect(s.trumpCard).toBe(s.deck[0]);
    expect(allCards(s)).toEqual(DECK);
    expect(s.defender).toBe((s.attacker + 1) % players);
    expect(s.turn).toBe(s.attacker);
  });

  test('the lowest trump attacks first', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = newGame(3, seeded(seed));
      const trumps = s.hands.flat().filter((c) => suitOf(c) === suitOf(s.trumpCard));
      if (trumps.length) expect(s.hands[s.attacker]).toContain(Math.min(...trumps));
    }
  });

  test('with no trump in any hand, the first attacker is random', () => {
    const first = new Set<number>();
    for (let seed = 0; seed < 60000 && first.size < 2; seed++) {
      const s = newGame(2, seeded(seed));
      if (!s.hands.flat().some((c) => suitOf(c) === suitOf(s.trumpCard))) first.add(s.attacker);
    }
    expect(first.size).toBe(2);
  });
});

describe('six players', () => {
  test('all 36 cards are dealt, and one of them, shown to everyone, sets trumps', () => {
    const holders = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const s = newGame(6, seeded(seed));
      expect(s.hands.map((h) => h.length)).toEqual(Array(6).fill(6));
      expect(s.deck).toEqual([]);
      expect(allCards(s)).toEqual(DECK);
      expect(isState(s)).toBe(true);
      const holder = s.hands.findIndex((h) => h.includes(s.trumpCard));
      expect(s.known).toEqual(s.hands.map((_, seat) => (seat === holder ? [s.trumpCard] : [])));
      holders.add(holder);
    }
    expect(holders.size).toBe(6); // it is not always the same seat that gets a trump
  });
  test('seven is too many', () => {
    const s = newGame(6, seeded(1));
    expect(isState({ ...s, hands: [...s.hands, []], passed: [...s.passed, false], known: [...s.known, []] })).toBe(false);
  });
});

/** Plays for a given seat, whoever the game is waiting for. */
const by = (s: State, seat: number, a: Action) => {
  expect(legalActions(viewOf(s, seat))).toContainEqual(a);
  return act(s, a, seat);
};
const can = (s: State, seat: number) => legalActions(viewOf(s, seat));

describe('throwing in while the defender thinks', () => {
  const start = () => play(deal(['h6 d6 c6 cA', 'h9 d9 dK dQ', 's7 c7 c8'], 's8 c10'), attack('h6'));

  test('the attacker may add cards of the ranks on the table at once', () => {
    const s = by(start(), 0, attack('d6'));
    expect(s.table.map((p) => p.attack)).toEqual(cards('h6 d6'));
    expect(s.turn).toBe(1);
    expect(can(s, 0)).toEqual(expect.arrayContaining([attack('c6'), PASS]));
    expect(can(s, 0)).toHaveLength(2);
    expect(can(s, 1)).toEqual(expect.arrayContaining([beat('h9'), beat('d9'), TAKE]));
  });

  test('the round goes on until each card is beaten', () => {
    const s = by(by(start(), 0, attack('d6')), 0, PASS);
    const t = play(s, beat('h9'));
    expect(t.table).toHaveLength(2);
    expect(t.turn).toBe(1);
  });

  test('never more cards than the defender can hold', () => {
    const s = play(deal(['h6 d6 c6', 'h9 dK'], 's8 c10'), attack('h6'));
    const t = by(s, 0, attack('d6'));
    expect(can(t, 0)).toEqual([PASS]);
  });

  test('the defender cannot throw in, and nobody can before the first card', () => {
    const s = deal(['h6 cA', 'h9 dK', 'd6 c7'], 's8');
    expect(can(s, 1)).toEqual([]);
    expect(can(s, 2)).toEqual([]);
  });
});

describe('the one who starts goes first', () => {
  const start = () => play(deal(['h6 c9 cA', 'h9 d9 dK dQ', 'd6 s9 c8'], 's8 c10'), attack('h6'));

  test('the other attacker waits until the starter is done, even once all is beaten', () => {
    expect(can(start(), 2)).toEqual([]);
    const s = play(start(), beat('h9'));
    expect(s.turn).toBe(0);
    expect(can(s, 2)).toEqual([]);
    const t = play(s, PASS);
    expect(t.turn).toBe(2);
    expect(can(t, 2)).toEqual(expect.arrayContaining([attack('d6'), attack('s9'), PASS]));
  });

  test('the starter may be done while the defender still thinks', () => {
    const s = by(start(), 0, PASS);
    expect(s.turn).toBe(1);
    expect(can(s, 0)).toEqual([]);
    expect(can(s, 2)).toEqual(expect.arrayContaining([attack('d6'), PASS]));
    expect(by(s, 2, attack('d6')).table).toHaveLength(2);
  });

  test('a starter with nothing that fits can still say done', () => {
    expect(can(start(), 0)).toEqual([PASS]);
  });

  test('after that both may throw in, in any order, until the round ends', () => {
    // The nine is new on the table, so the starter is asked again, but no longer holds up the other.
    const s = play(by(start(), 0, PASS), beat('h9'));
    expect(can(s, 0)).toEqual(expect.arrayContaining([attack('c9'), PASS]));
    expect(can(s, 2)).toEqual(expect.arrayContaining([attack('s9'), PASS]));
    const t = by(by(s, 2, attack('s9')), 0, attack('c9'));
    expect(t.table).toHaveLength(3);
  });

  test('whoever is done is asked again only when a new rank appears', () => {
    const s = play(deal(['h6 d9 cA', 'h9 c10 dK', 'c9 cJ c8'], 's8 sJ'), attack('h6'), beat('h9'), PASS, attack('c9'));
    expect(can(play({ ...s, hands: [s.hands[0], cards('c9 dK'), s.hands[2]] }), 0)).toEqual([]);
    const t = play({ ...s, hands: [cards('d9 h10'), s.hands[1], s.hands[2]] }, beat('c10'));
    expect(can(t, 0)).toContainEqual(attack('h10'));
  });

  test('when the defender takes, the starter still goes first', () => {
    const s = play(deal(['h6 c6 cA', 'h9 d9 dK dQ', 'd6 s9 c8'], 's8 c10'), attack('h6'), TAKE);
    expect(can(s, 0)).toEqual(expect.arrayContaining([attack('c6'), PASS]));
    expect(can(s, 2)).toEqual([]);
    const t = play(s, PASS);
    expect(can(t, 2)).toEqual(expect.arrayContaining([attack('d6'), PASS]));
  });

  test('a starter without cards holds nobody up', () => {
    const s = play(deal(['h6', 'h9 d9 dK dQ', 'd6 s9 c8'], ''), attack('h6'));
    expect(can(s, 2)).toContainEqual(attack('d6'));
  });

  test('the next round starts closed again, and so does an attack that was passed on', () => {
    const s = play(by(start(), 0, PASS), beat('h9'));
    const t = by(by(s, 0, PASS), 2, PASS);
    expect(t.table).toEqual([]);
    const after = play(t, attack('d9'));
    expect(can(after, 0)).toEqual([]);
    const passed = by(play(deal(['h6 c6 cA', 'd6 s6 dK', 'h9 c9 cK'], 's8 c10'), attack('h6')), 0, PASS);
    const u = play(passed, passOn('d6'));
    expect(u.attacker).toBe(1);
    expect(can(u, 1)).toContainEqual(attack('s6'));
    expect(can(u, 0)).toEqual([]);
  });
});

describe('only the neighbours of the defender attack', () => {
  const hands = ['h6 cA cK', 'h9 dK dQ', 'd6 c8 hK', 'c6 c7 hQ', 's6 s7 hA'];

  test.each([4, 5])('with %i players', (n) => {
    const s = by(play(deal(hands.slice(0, n), 's8 c10'), attack('h6')), 0, PASS);
    expect(can(s, 2)).toContainEqual(attack('d6'));
    for (let seat = 3; seat < n; seat++) expect(can(s, seat)).toEqual([]);
    const t = play(by(s, 2, PASS), beat('h9'), PASS, PASS);
    expect(t.table).toEqual([]); // the far players hold sixes, but are not asked
  });

  test('after a pass they are the neighbours of the new defender', () => {
    const s = by(play(deal(['h6 cA cK', 'd6 dK dQ', 'h9 c8 hK', 'c6 c7 hQ', 's6 s7 hA'], 's8 c10'), attack('h6'), passOn('d6')), 1, PASS);
    expect(can(s, 0)).toEqual([]);
    expect(can(s, 3)).toContainEqual(attack('c6'));
    expect(can(s, 4)).toEqual([]);
  });

  test('players who are out are skipped', () => {
    const s = by(play(deal(['h6 cA cK', 'h9 dK dQ', '', 'c6 c7 hQ', 's6 s7 hA'], ''), attack('h6')), 0, PASS);
    expect(can(s, 3)).toContainEqual(attack('c6'));
    expect(can(s, 4)).toEqual([]);
    // The starter goes out with the first card: the seat before takes the place.
    const t = play(deal(['h6', 'h9 dK dQ', 'd6 c8 hK', 'c6 c7 hQ', 's6 s7 hA'], ''), attack('h6'));
    expect(can(t, 4)).toContainEqual(attack('s6'));
    expect(can(t, 2)).toContainEqual(attack('d6'));
    expect(can(t, 3)).toEqual([]);
  });
});

describe('what each player is doing, for all to see', () => {
  const stances = (s: State) => s.hands.map((_, seat) => stanceOf(viewOf(s, 0), seat));
  const start = () => deal(['h6 cA cK', 'h9 dK dQ', 'd6 c8 hK', 'c6 c7 hQ', 's7 hA'], 's8 c10');

  test('before the first card one attacks and one defends', () => {
    expect(stances(start())).toEqual(['attacks', 'defends', 'waits', null, null]);
  });
  test('the starter first; the other neighbour waits, and the far ones have no part', () => {
    const s = play(start(), attack('h6'));
    expect(stances(s)).toEqual(['attacks', 'defends', 'waits', null, null]);
    expect(stances(by(s, 0, PASS))).toEqual(['done', 'defends', 'attacks', null, null]);
  });
  test('a defender who gives up takes, while the others may still add', () => {
    expect(stances(play(start(), attack('h6'), TAKE))).toEqual(['attacks', 'takes', 'waits', null, null]);
  });
  test('if everyone attacks, all but the starter wait', () => {
    expect(stances({ ...start(), neighbours: false })).toEqual(['attacks', 'defends', 'waits', 'waits', 'waits']);
  });
  test('someone out of the game has no part', () => {
    const s = play(deal(['h6 cA', 'h9 dK', '', 'c6 c7'], ''), attack('h6'));
    expect(stances(s)).toEqual(['attacks', 'defends', null, 'waits']);
  });
});

describe('everyone may attack, if so chosen', () => {
  const hands = ['h6 cA cK', 'h9 dK dQ', 'd6 c8 hK', 'c6 c7 hQ', 's6 s7 hA'];
  const start = () => play(deal(hands, 's8 c10', { neighbours: false }), attack('h6'));

  test('all but the defender, once the starter is done', () => {
    for (const seat of [2, 3, 4]) expect(can(start(), seat)).toEqual([]);
    const s = by(start(), 0, PASS);
    expect(can(s, 2)).toContainEqual(attack('d6'));
    expect(can(s, 3)).toContainEqual(attack('c6'));
    expect(can(s, 4)).toContainEqual(attack('s6'));
    expect(by(s, 3, attack('c6')).table).toHaveLength(2);
  });

  test('when all is beaten the round waits for each of them', () => {
    const s = play(start(), beat('h9'));
    expect(s.turn).toBe(0);
    const t = play(by(by(play(s, PASS), 4, PASS), 2, PASS));
    expect(t.turn).toBe(3);
    expect(play(t, PASS).table).toEqual([]);
  });

  test('players who are out are left out', () => {
    const s = by(play(deal(['h6 cA', 'h9 dK dQ', '', 'c6 c7 hQ', 's6 s7'], '', { neighbours: false }), attack('h6')), 0, PASS);
    expect([0, 1, 2, 3, 4].filter((seat) => can(s, seat).some((a) => a.type === 'attack'))).toEqual([3, 4]);
  });

  test('a new game has only the neighbours attack unless told otherwise', () => {
    expect(newGame(4, seeded(1)).neighbours).toBe(true);
    expect(newGame(4, seeded(1), { neighbours: false }).neighbours).toBe(false);
  });
});

test('passing on can be switched off', () => {
  const hands = ['h6 cA cK', 'd6 h9 dK', 'h7 d7 cQ'];
  const s = play(deal(hands, 's6 c7', { passing: false }), attack('h6'));
  expect(can(s, 1).some((a) => a.type === 'passOn')).toBe(false);
  expect(newGame(3, seeded(1), { passing: false }).passing).toBe(false);
  expect(newGame(3, seeded(1)).passing).toBe(true);
});

test('a game saved before these rules opens, with passing on', () => {
  const { passing: _p, open: _o, neighbours: _n, ...old } = play(deal(['h6 cA cK', 'd6 h9 dK', 'h7 d7 c6'], 's6 c7'), attack('h6'));
  expect(isState(old)).toBe(true);
  expect(can(old, 1)).toContainEqual(passOn('d6'));
  // It was the third player's turn to throw in; the starter had nothing.
  const third = { ...old, table: [{ attack: card('h6'), beat: card('h9') }], hands: [cards('cA cK'), cards('d6 dK'), cards('h7 d7 c6')], turn: 2 };
  expect(isState(third)).toBe(true);
  expect(can(third, 2)).toContainEqual(attack('c6'));
});

describe('the limit of five', () => {
  const start = () => deal(['h6 cA cK cQ cJ c10', 'h9 dK dQ dJ d10 d9', 'c6 c7 c8 c9 h7 h8'], 's6 s7 s8 s9 s10 sJ d6 d7 d8 hK hA', { discard: [], firstRound: true, limit: 5 });
  // The helper discards unnamed cards, so put the rest in the deck instead.
  const full = () => {
    const s = start();
    const named = new Set([...s.hands.flat(), ...s.deck]);
    return { ...s, deck: [...s.deck, ...DECK.filter((c) => !named.has(c))] };
  };
  test('holds until something has been beaten and put aside', () => {
    const taken = play(full(), attack('h6'), TAKE);
    const next = taken.table.length ? play(taken, PASS) : taken;
    expect(next.discard).toEqual([]);
    expect(next.limit).toBe(5);
  });
  test('ends with the first beaten round', () => {
    let s = play(full(), attack('h6'), beat('h9'));
    while (s.table.length) s = play(s, PASS);
    expect(s.discard).toHaveLength(2);
    expect(s.limit).toBe(6);
  });
});

describe('beating', () => {
  const hand = 's7 sA h8 h10 d7 dK';
  test('a higher card of the suit, or any trump', () => {
    const s = play(deal(['h9 c6', hand], 's6'), attack('h9'));
    expect(s.turn).toBe(1);
    expect(legal(s)).toEqual(expect.arrayContaining([beat('h10'), beat('s7'), beat('sA'), TAKE]));
    expect(legal(s)).toHaveLength(4);
  });
  test('a trump only by a higher trump', () => {
    const s = play(deal(['s9 c6', hand], 's6'), attack('s9'));
    expect(legal(s)).toEqual(expect.arrayContaining([beat('sA'), TAKE]));
    expect(legal(s)).toHaveLength(2);
  });
});

describe('throwing in', () => {
  test('only ranks on the table, counting the cards that beat; the attacker is asked first', () => {
    const s = play(deal(['h6 d6 c9 cA', 'h9 dK dQ dJ', 'd9 c7 s8'], 's6'), attack('h6'), beat('h9'));
    expect(s.turn).toBe(0);
    expect(legal(s)).toEqual(expect.arrayContaining([attack('d6'), attack('c9'), PASS]));
    expect(legal(s)).toHaveLength(3);
    const t = play(s, PASS);
    expect(t.turn).toBe(2);
    expect(legal(t)).toEqual(expect.arrayContaining([attack('d9'), PASS]));
    expect(legal(t)).toHaveLength(2);
  });

  test('the others wait for the starter to say done, even if the starter has nothing that fits', () => {
    for (const neighbours of [true, false]) {
      for (const answer of [beat('h9'), TAKE]) {
        const s = play(deal(['h6 cA', 'h9 dK dQ', 'd9 d6 c7', 's9 c6 c8'], 's6', { neighbours }), attack('h6'), answer);
        expect(s.turn).toBe(0);
        expect(can(s, 0)).toEqual([PASS]);
        for (const seat of [2, 3]) expect(can(s, seat)).toEqual([]);
        const t = play(s, PASS);
        expect(t.turn).toBe(2);
        expect(can(t, 2)).toContainEqual(attack('d6'));
      }
    }
  });

  test.each([
    ['two players', ['h6 cA', 'h9 dK']],
    ['nobody holds a card that fits', ['h6 cA', 'h9 dK', 'd8 c7']],
    ['the starter has no cards left but will draw', ['h6', 'h9 dK', 'd8 c7']],
    ['the table is full', ['h6 d6 d9', 'h9', 'd8 c9']],
  ])('no attacker is ever skipped: %s', (_, hands) => {
    let s = play(deal(hands, 's6 s7 s8'), attack('h6'), beat('h9'));
    for (const seat of hands.length === 2 ? [0] : [0, 2]) {
      expect(s.table).toHaveLength(1);
      expect(s.turn).toBe(seat);
      expect(can(s, seat)).toContainEqual(PASS);
      s = play(s, PASS);
    }
    expect(s.table).toEqual([]);
  });

  test('only someone who is out of the game is not waited for', () => {
    const s = play(deal(['h6', 'h9 dK', 'd8 c7'], ''), attack('h6'), beat('h9'));
    expect(s.turn).toBe(2);
    expect(play(s, PASS).table).toEqual([]);
  });

  test('someone who passed is asked again after a card of a new rank is played', () => {
    const s = play(deal(['h6 d6 c8', 'h9 d10 dK', 'c9 c7'], 's6'), attack('h6'), beat('h9'), PASS, attack('c9'));
    expect(s.turn).toBe(1);
    const t = play({ ...s, hands: [s.hands[0], [...s.hands[1], card('c10')], s.hands[2]] }, beat('c10'));
    expect(t.turn).toBe(0);
    expect(legal(t)).toContainEqual(attack('d6'));
  });

  test('never more than six cards, five in the first round, or the defender’s hand', () => {
    const attackers = 'h6 d6 c6 h7 d7 c7 h8';
    const count = (more: Partial<State>, defender = 's6 s7 s8 h9 h10 hJ hQ hK') => {
      let s = deal([attackers, defender, 'd8 c8 dA'], 's9', more);
      s = play(s, attack('h6'), TAKE);
      let n = 1;
      while (s.taking) {
        const card = legal(s).find((a) => a.type === 'attack');
        // Ranks 7 and 8 become legal once somebody has shown them; here only sixes match.
        s = act(s, card ?? PASS);
        if (card) n++;
      }
      return n;
    };
    expect(count({ limit: 6 })).toBe(3);
    expect(count({ limit: 2 })).toBe(2);
    expect(newGame(3, seeded(1)).limit).toBe(5);
    // A later round is held to six, and to the hand of the defender.
    const later = play(deal(['h6', 'h7 d8', 'cA'], ''), attack('h6'), beat('h7'), PASS);
    expect(later.firstRound).toBe(false);
    expect(later.limit).toBe(1);
    const six = play(deal(['h6 c6', 'h7 d8', 'cA cK cQ cJ c10 c9 c8'], ''), attack('h6'), beat('h7'), PASS, PASS);
    expect(six.attacker).toBe(1);
    expect(six.limit).toBe(6);
  });
});

describe('passing on', () => {
  const DECK_LEFT = 's6 c7 c8 d10 dJ dA';

  test('a card of the same rank moves the attack to the next player', () => {
    const s = play(deal(['h6 cA cK', 'd6 h9 dK', 'h7 d7 cQ cJ'], DECK_LEFT), attack('h6'));
    expect(legal(s)).toContainEqual(passOn('d6'));
    const t = play(s, passOn('d6'));
    expect([t.attacker, t.defender, t.turn]).toEqual([1, 2, 2]);
    expect(t.table).toEqual([{ attack: card('h6'), beat: null }, { attack: card('d6'), beat: null }]);
    expect(t.hands[1]).toEqual(cards('h9 dK'));
  });

  test('the new defender beats the cards one by one, or takes them all', () => {
    const s = play(deal(['h6 cA cK', 'd6 h9 dK', 'h7 d7 cQ cJ'], DECK_LEFT), attack('h6'), passOn('d6'));
    // d7 only beats d6, so it goes there although h6 comes first.
    const t = play(s, beat('d7'));
    expect(t.turn).toBe(2);
    expect(t.table[1].beat).toBe(card('d7'));
    expect(legal(t)).toEqual(expect.arrayContaining([beat('h7'), TAKE]));
    expect(play(t, beat('h7')).table.every((p) => p.beat !== null)).toBe(true);
    const after = play(s, TAKE, PASS, PASS);
    expect(after.hands[2]).toEqual(expect.arrayContaining(cards('h6 d6 h7 d7 cQ cJ')));
  });

  test('a beating card can be put on a chosen card', () => {
    const s = play(deal(['h6 cA cK', 'd6 h9 dK', 's7 d7 cQ cJ'], DECK_LEFT), attack('h6'), passOn('d6'));
    const t = act(s, { type: 'beat', card: card('s7'), on: card('d6') });
    expect(t.table.map((p) => p.beat)).toEqual([null, card('s7')]);
    expect(act(s, beat('s7')).table.map((p) => p.beat)).toEqual([card('s7'), null]);
  });

  test('it can go round again, and with two players it comes back', () => {
    const three = play(deal(['h6 cA cK hA', 'd6 h9 dK', 'c6 d7 cQ cJ'], DECK_LEFT), attack('h6'), passOn('d6'), passOn('c6'));
    expect([three.attacker, three.defender]).toEqual([2, 0]);
    const two = play(deal(['h6 cA cK', 'd6 h9 dK'], DECK_LEFT), attack('h6'), passOn('d6'));
    expect([two.attacker, two.defender, two.turn]).toEqual([1, 0, 0]);
  });

  test('not after a card has been beaten', () => {
    const s = play(deal(['h6 d6 cA', 'c6 h9 dK dQ', 'd7 cQ'], DECK_LEFT), attack('h6'), beat('h9'), attack('d6'));
    expect(legal(s).some((a) => a.type === 'passOn')).toBe(false);
  });

  test('not to somebody with too few cards', () => {
    const s = play(deal(['h6 cA', 'd6 h9 dK', 'd7'], ''), attack('h6'));
    expect(legal(s).some((a) => a.type === 'passOn')).toBe(false);
  });

  test('players who are out are skipped, and the limit follows the new defender', () => {
    const s = play(deal(['h6 cA cK', 'd6 h9 dK', '', 'h7 d7 cQ'], ''), attack('h6'), passOn('d6'));
    expect(s.defender).toBe(3);
    expect(s.limit).toBe(3);
  });

  test('a trump of the same rank can beat or pass on', () => {
    const s = play(deal(['h7 cA cK', 's7 h9 dK', 'd7 cQ cJ'], DECK_LEFT), attack('h7'));
    expect(legal(s)).toEqual(expect.arrayContaining([beat('s7'), passOn('s7')]));
  });

  test('not when nobody else has cards left', () => {
    const s = play(deal(['h6', 'd6 h9'], ''), attack('h6'));
    expect(legal(s).some((a) => a.type === 'passOn')).toBe(false);
  });

  test('passing on the last card can win', () => {
    const s = play(deal(['h6 cA', 'd6'], ''), attack('h6'));
    expect(legal(s).some((a) => a.type === 'passOn')).toBe(false); // seat 0 has only one card left
    const t = play(deal(['h6 cA cK', 'd6'], ''), attack('h6'), passOn('d6'), TAKE);
    expect(outcome(t)).toBe(0);
  });
});

describe('the end of a round', () => {
  test('all beaten: the cards are discarded and the defender attacks', () => {
    const s = play(deal(['h6 cA', 'h9 dK', 'd8 c7'], ''), attack('h6'), beat('h9'), PASS, PASS);
    expect(s.table).toEqual([]);
    expect(s.discard).toEqual(expect.arrayContaining(cards('h6 h9')));
    expect([s.attacker, s.defender, s.turn]).toEqual([1, 2, 1]);
    expect(s.last).toEqual({ table: [{ attack: card('h6'), beat: card('h9') }], taken: false, defender: 1 });
  });

  test('taking: the others may still add cards, then the defender has them all and misses a turn', () => {
    const s = play(deal(['h6 d6 cA', 'h9 dK dQ', 'c6 c7'], ''), attack('h6'), TAKE);
    expect(s.taking).toBe(true);
    const t = play(s, attack('d6'), PASS, attack('c6'), PASS);
    expect(sorted(t.hands[1])).toEqual(sorted(cards('h9 dK dQ h6 d6 c6')));
    expect(t.known[1]).toEqual(expect.arrayContaining(cards('h6 d6 c6')));
    expect(t.last?.taken).toBe(true);
    expect([t.attacker, t.defender]).toEqual([2, 0]);
  });

  test('refill: attacker first, then the others, defender last', () => {
    // Seat 1 attacks seat 2 of four. The deck has three cards: h7 is drawn first.
    const s = deal(['cA cK cQ cJ c10', 'd6 d10 dJ dQ dK dA', 'd7 h8 h9 h10 hJ hQ', 'c6 c7 c8 c9 s7'], 's6 h6 h7', { attacker: 1, defender: 2, turn: 1 });
    const u = play(s, attack('d6'), beat('d7'), PASS, PASS);
    expect(u.hands[1]).toContain(card('h7'));
    expect(u.hands[3]).toContain(card('h6'));
    expect(u.hands[0]).toContain(card('s6')); // the trump goes last
    expect(u.hands[2]).toHaveLength(5);
    expect(u.deck).toEqual([]);
  });
});

describe('the end of the game', () => {
  test('the last one with cards is the durak', () => {
    const s = play(deal(['h6', 'h9 dK'], ''), attack('h6'), beat('h9'));
    expect(outcome(s)).toBe(1);
    expect(legal(s)).toEqual([]);
  });
  test('if the last cards go together it is a draw', () => {
    expect(outcome(play(deal(['h6', 'h9'], ''), attack('h6'), beat('h9')))).toBe('draw');
  });
  test('a defender who takes the last card is the durak', () => {
    expect(outcome(play(deal(['h9', 'h6'], ''), attack('h9'), TAKE))).toBe(1);
  });
  test('players who are out are skipped', () => {
    const s = play(deal(['h6', 'h9 dK', 'd8 c7', 'cA'], ''), attack('h6'), beat('h9'), PASS, PASS);
    expect(outcome(s)).toBeNull();
    expect(isOut(s, 0)).toBe(true);
    const t = play({ ...s, attacker: 3, defender: 1, turn: 3, limit: 1 }, attack('cA'), TAKE, PASS);
    expect([t.attacker, t.defender]).toEqual([2, 1]); // 3 is out as well, and 0 before
  });
  test('if the defender goes out, the next one attacks', () => {
    const s = play(deal(['h6 cK', 'h9', 'd8 c7'], ''), attack('h6'), beat('h9'), PASS, PASS);
    expect([s.attacker, s.defender]).toEqual([2, 0]);
  });
});

test('a view shows only what that player may know', () => {
  const s = newGame(3, seeded(5));
  const v = viewOf(s, 1);
  expect(v.hand).toEqual(s.hands[1]);
  expect(v.counts).toEqual([6, 6, 6]);
  expect(v.deckCount).toBe(18);
  // Same for any arrangement of the cards it cannot see.
  const other = { ...s, hands: [s.hands[2], s.hands[1], s.hands[0]], deck: [s.deck[0], ...s.deck.slice(1).reverse()] };
  expect(viewOf(other, 1)).toEqual(v);
});

test('act leaves its input alone', () => {
  const s = deal(['h6 cA', 'h9 dK', 'd8 c7'], 's6');
  const copy = JSON.parse(JSON.stringify(s));
  play(s, attack('h6'), beat('h9'));
  expect(s).toEqual(copy);
});

test.each([
  [true, true],
  [false, true],
  [true, false],
  [false, false],
])('random games of anyone who may act keep every card, stay valid and finish; passing %s, neighbours only %s', (passing, neighbours) => {
  for (let g = 0; g < 300; g++) {
    const rng = seeded(g);
    let s = newGame(2 + (g % 5), rng, { passing, neighbours });
    for (let n = 0; outcome(s) === null; n++) {
      if (n > 5000) throw new Error('game does not end');
      if (!isState(s) || String(allCards(s)) !== String(DECK)) throw new Error(`broken state in game ${g}`);
      expect(s.table.length).toBeLessThanOrEqual(s.limit);
      expect(s.table.filter((p) => p.beat === null).length).toBeLessThanOrEqual(s.taking ? 6 : s.hands[s.defender].length);
      expect(legal(s).length).toBeGreaterThan(0);
      const all = s.hands.flatMap((_, seat) => can(s, seat).map((a) => ({ seat, a })));
      expect(new Set(all.map((x) => x.seat)).size).toBeLessThanOrEqual(neighbours ? 3 : 6);
      const { seat, a } = all[Math.floor(rng() * all.length)];
      if (!passing) expect(a.type).not.toBe('passOn');
      s = act(s, a, seat);
    }
    expect(allCards(s)).toEqual(DECK);
  }
});

test('isState rejects damaged saves', () => {
  const s = newGame(2, seeded(3));
  expect(isState(JSON.parse(JSON.stringify(s)))).toBe(true);
  for (const bad of [
    null, {}, { ...s, hands: [s.hands[0]] }, { ...s, hands: [s.hands[0], s.hands[0]] }, { ...s, deck: s.deck.slice(1) },
    { ...s, turn: 5 }, { ...s, attacker: s.defender }, { ...s, trumpCard: 99 }, { ...s, table: 'x' }, { ...s, limit: 9 },
    { ...s, passed: [] }, { ...s, known: null }, { ...s, taking: 1 }, { ...s, open: 1 }, { ...s, passing: 'no' }, { ...s, neighbours: 1 }, { ...s, last: { table: 1 } },
  ]) {
    expect(isState(bad)).toBe(false);
  }
});
