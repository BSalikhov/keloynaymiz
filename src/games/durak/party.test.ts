import { Group } from '@/shared/friends/group';
import { isSavedGame } from '@/shared/friends/saved';
import { join as joinWith } from '@/shared/friends/testing';

import { ROUND_MS, type Update } from './engine';
import { durakParty } from './party';
import { legalActions, type Action, type State } from './rules';
import { deal } from './testing';

const isSaved = isSavedGame(durakParty);
const me = { id: 'host', name: 'Bek' };
function newGroup() {
  const group = new Group(me);
  group.pick(durakParty);
  return group;
}
const join = (group: Group, id: string, name: string) => joinWith(group, [durakParty], id, name);
const mine = (group: Group) => group.table!.source!;
const stateOf = (group: Group): State => group.table!.engine.state;
type SavedPlayer = { id: string; name: string; kind: 'host' | 'friend' | 'computer' };
const resume = (state: State, ...others: SavedPlayer[]) =>
  Group.resume(durakParty, { state, level: 'easy', players: [{ ...me, kind: 'host' }, ...others] }, me);
const computer: SavedPlayer = { id: '', name: '', kind: 'computer' };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('friends come into the lobby and everyone sees the names', () => {
  const group = newGroup();
  const anna = join(group, 'a', 'Anna').guest;
  const ali = join(group, 'b', 'Ali').guest;
  expect(group.names()).toEqual(['Bek', 'Anna', 'Ali']);
  expect(anna.names).toEqual(['Bek', 'Anna', 'Ali']);
  expect(ali.names).toEqual(anna.names);
  expect(anna.stage).toBe('lobby');
});

test('names are tidied, and two people with one name can be told apart', () => {
  const group = newGroup();
  join(group, 'a', '  Anna  ');
  join(group, 'b', 'Anna');
  join(group, 'c', 'A very long name indeed');
  join(group, 'd', ' ');
  expect(group.names()).toEqual(['Bek', 'Anna', 'Anna 2', 'A very long ', '?']);
});

test('the host picks how many play; computers fill the empty seats and friends take their place', () => {
  const group = newGroup();
  expect([group.size(), group.canStart()]).toEqual([1, false]);
  group.setSize(4);
  expect([group.size(), group.canStart()]).toEqual([4, true]);
  const anna = join(group, 'a', 'Anna').guest;
  join(group, 'b', 'Ali');
  expect([group.size(), group.hasComputer()]).toEqual([4, true]);
  group.setSize(2); // never sends a person away
  expect([group.size(), group.hasComputer()]).toEqual([3, false]);
  join(group, 'c', 'Vali');
  expect(group.size()).toBe(4);
  group.setSize(9);
  group.start();
  expect(anna.names).toEqual(['Bek', 'Anna', 'Ali', 'Vali', null, null]);
  group.end();
});

test('passing and who may attack are as the host chose, and stay so in the next game', () => {
  const chosen = (group: Group) => [mine(group).current().view.passing, mine(group).current().view.neighbours];
  const usual = newGroup();
  usual.setSize(2);
  usual.start();
  expect(chosen(usual)).toEqual([true, true]);
  const group = newGroup();
  group.setSize(2);
  group.setChoices({ passing: 'off', attackers: 'all' });
  group.start();
  expect(chosen(group)).toEqual([false, false]);
  const again = resume(stateOf(group), computer);
  again.again();
  expect(chosen(again)).toEqual([false, false]);
  [usual, group, again].forEach((r) => r.end());
});

test('each phone gets its own cards and nobody else’s', () => {
  const group = newGroup();
  const { guest: anna, sent } = join(group, 'a', 'Anna');
  const ali = join(group, 'b', 'Ali').guest;
  group.start();
  const { hands } = stateOf(group);
  expect(mine(group).current().view.hand).toEqual(hands[0]);
  expect(anna.source.current().view.hand).toEqual(hands[1]);
  expect(ali.source.current().view.hand).toEqual(hands[2]);
  expect(sent.join()).not.toMatch(/"hands"|"deck"/);
});

test('a whole game is played to the end across the lines, with a computer in the third seat', () => {
  const group = newGroup();
  const anna = join(group, 'a', 'Anna').guest;
  group.setSize(3);
  group.setLevel('medium');
  group.start();
  const seen: Update[] = [];
  anna.source.listen((u) => seen.push(u));
  for (let n = 0; n < 3000 && mine(group).current().end === null; n++) {
    for (const source of [mine(group), anna.source]) {
      const { view, end } = source.current();
      const legal = end === null ? legalActions(view) : [];
      if (legal.length) source.act(legal[n % legal.length]);
    }
    jest.advanceTimersByTime(ROUND_MS);
  }
  expect(mine(group).current().end).not.toBeNull();
  expect(anna.source.current().end).toEqual(mine(group).current().end);
  expect(seen.length).toBeGreaterThan(5);
  expect(seen.some((u) => u.closing)).toBe(true);
  // Another game, on the same lines.
  group.again();
  expect(anna.game).toBe(2);
  expect(anna.source.current().end).toBeNull();
  expect(anna.source.current().view.hand).toHaveLength(6);
});

describe('playing again', () => {
  /** Three people whose game has just ended. */
  function ended() {
    const state = deal(['', 'h9 dK', ''], '', { attacker: 1, defender: 0, turn: 1 });
    const group = resume(state, { id: 'a', name: 'Anna', kind: 'friend' }, { id: 'b', name: 'Ali', kind: 'friend' });
    return { group, anna: join(group, 'a', 'Anna'), ali: join(group, 'b', 'Ali') };
  }

  test('the next game starts once everyone wants it, whoever asks first', () => {
    const { group, anna, ali } = ended();
    const { game } = group.table!;
    anna.guest.again();
    expect(group.table!.votes(0)).toEqual({ asked: false, ready: ['Anna'], waiting: ['Bek', 'Ali'] });
    expect(ali.guest.votes).toEqual({ asked: false, ready: ['Anna'], waiting: ['Bek', 'Ali'] });
    expect(anna.guest.votes).toEqual({ asked: true, ready: ['Anna'], waiting: ['Bek', 'Ali'] });
    group.table!.wantAgain(0);
    anna.guest.again(); // twice is still once
    expect(group.table!.game).toBe(game);
    ali.guest.again();
    expect(group.table!.game).toBe(game + 1);
    expect(ali.guest.source.current().end).toBeNull();
    for (const votes of [group.table!.votes(0), anna.guest.votes, ali.guest.votes]) expect(votes).toBeNull();
    group.end();
  });

  test('the host may start without waiting, and is not held up by someone who left', () => {
    const { group, anna, ali } = ended();
    const { game } = group.table!;
    ali.guest.leave();
    group.table!.wantAgain(0);
    anna.guest.again();
    expect(group.table!.game).toBe(game);
    expect(group.table!.votes(0)?.waiting).toEqual(['Ali']);
    group.again();
    expect(group.table!.game).toBe(game + 1);
    expect(group.table!.missing()).toEqual(['Ali']); // back by a new scan, or the computer plays
    group.end();
  });

  test('someone who comes back still sees who is ready', () => {
    const { group, anna, ali } = ended();
    anna.guest.again();
    ali.theirs.close();
    expect(join(group, 'b', 'Ali').guest.votes?.ready).toEqual(['Anna']);
    group.end();
  });

  test('nobody can ask during a game, for another game, or without a seat', () => {
    const group = newGroup();
    const anna = join(group, 'a', 'Anna');
    group.start();
    anna.guest.again();
    group.table!.wantAgain(0);
    expect(group.table!.game).toBe(1);
    expect(group.table!.votes(0)).toBeNull();
    group.end();
    const over = ended();
    over.anna.theirs.send({ t: 'again', game: 99 });
    over.anna.theirs.send({ t: 'again' });
    expect(over.group.table!.votes(0)?.ready).toEqual([]);
    over.group.end();
  });

  test('against computers alone it starts at once', () => {
    const state = deal(['', 'h9 dK'], '', { attacker: 1, defender: 0, turn: 1 });
    const group = resume(state, computer);
    group.table!.wantAgain(0);
    expect(group.table!.game).toBe(2);
    group.end();
  });
});

test('a friend cannot move for somebody else or play a card they do not have', () => {
  const group = newGroup();
  const anna = join(group, 'a', 'Anna');
  group.start();
  const before = stateOf(group);
  const other = before.hands[0][0];
  for (const action of [{ type: 'attack', card: other }, { type: 'attack', card: 99 }, { type: 'nonsense' }, null, { type: 'attack', card: 'x' }]) {
    anna.theirs.send({ t: 'act', game: 1, action: action as Action });
  }
  anna.theirs.send({ t: 'act' });
  anna.theirs.send([1, 2]);
  expect(stateOf(group)).toBe(before);
});

test('when a friend drops out the game waits; they come back to the same cards', () => {
  const group = newGroup();
  const anna = join(group, 'a', 'Anna');
  const ali = join(group, 'b', 'Ali').guest;
  group.start();
  const hand = anna.guest.source.current().view.hand;
  anna.theirs.close();
  expect(group.table!.missing()).toEqual(['Anna']);
  expect(ali.missing).toEqual(['Anna']);
  const turn = stateOf(group).turn;
  const { view } = [mine(group), null, ali.source][turn]?.current() ?? { view: null };
  if (view) {
    [mine(group), null, ali.source][turn]!.act(legalActions(view)[0]);
    expect(stateOf(group).turn).toBe(turn); // nothing moves meanwhile
  }
  const back = join(group, 'a', 'Anna').guest;
  expect(group.table!.missing()).toEqual([]);
  expect(ali.missing).toEqual([]);
  expect(back.stage).toBe('game');
  expect(back.source.current().view.hand).toEqual(hand);
  expect(group.table!.names()).toEqual(['Bek', 'Anna', 'Ali']);
});

test('a line that goes quiet and comes back needs no new scan', () => {
  const group = newGroup();
  const { wire } = join(group, 'a', 'Anna');
  group.start();
  wire.onOnline(false);
  expect(group.table!.missing()).toEqual(['Anna']);
  wire.onOnline(true);
  expect(group.table!.missing()).toEqual([]);
});

test('the computer can take over a missing seat, and the friend can take it back', () => {
  const group = newGroup();
  const anna = join(group, 'a', 'Anna');
  group.start();
  anna.theirs.close();
  group.takeOver(1);
  expect(group.table!.missing()).toEqual([]);
  expect(group.table!.names()).toEqual(['Bek', 'Anna 🤖']);
  if (stateOf(group).turn === 0) mine(group).act(legalActions(mine(group).current().view)[0]);
  const before = stateOf(group);
  jest.advanceTimersByTime(3000);
  expect(stateOf(group)).not.toBe(before);
  const back = join(group, 'a', 'Anna').guest;
  expect(back.stage).toBe('game');
  expect(group.table!.names()).toEqual(['Bek', 'Anna']);
});

test('ending the game tells everyone', () => {
  const group = newGroup();
  const anna = join(group, 'a', 'Anna').guest;
  group.start();
  group.end();
  expect(anna.stage).toBe('over');
});

test('damaged saved games are refused', () => {
  for (const bad of [null, {}, { state: {}, level: 'easy', players: [] }, { state: null, level: 'x', players: [1] }]) {
    expect(isSaved(bad)).toBe(false);
  }
});
