import { checkersParty } from '@/games/checkers/party';
import { chessParty } from '@/games/chess/party';
import { newGame } from '@/games/chess/rules';
import { fen } from '@/games/chess/testing';
import { durakParty } from '@/games/durak/party';
import { load, save } from '@/shared/storage';

import { Group, MOST_PEOPLE } from './group';
import { Guest } from './guest';
import type { AnyRules } from './party';
import { forgetGame, loadLast } from './saved';
import { finder, join as joinWith, pair } from './testing';

const GAMES: AnyRules[] = [durakParty, chessParty, checkersParty];
const me = { id: 'h', name: 'Bek' };
const join = (group: Group, id: string, name: string, comesBack = false) => joinWith(group, GAMES, id, name, comesBack);
function three(comesBack = false) {
  const group = new Group(me);
  const anna = join(group, 'a', 'Anna', comesBack);
  const ali = join(group, 'b', 'Ali', comesBack);
  return { group, anna, ali };
}
const stages = (...guests: { guest: Guest }[]) => guests.map((g) => g.guest.stage);
/** White mates with one move. */
const nearlyOver = { board: fen('6k1/5ppp/8/8/8/8/8/R3K3 w - -'), white: 0 };
const mate = { from: 56, to: 0 };

beforeEach(() => jest.useFakeTimers({ doNotFake: ['Date', 'performance', 'setImmediate', 'nextTick'] }));
afterEach(() => jest.useRealTimers());

test('one connection is enough for one game after another', () => {
  const group = new Group(me);
  const { guest } = join(group, 'a', 'Anna');
  expect(guest.stage).toBe('lobby');
  expect(group.canStart()).toBe(false); // no game is picked yet
  const seen: (string | null)[] = [];
  for (const rules of [chessParty, durakParty, checkersParty] as AnyRules[]) {
    group.pick(rules);
    group.start();
    expect(guest.stage).toBe('game');
    seen.push(guest.plays);
    expect(guest.source.current()).toBeTruthy();
    const { sitting, dealt } = guest;
    expect(dealt).toBe(true);
    group.toList();
    expect(guest.stage).toBe('lobby');
    expect(guest.sitting).toBe(sitting);
    expect(guest.names).toEqual(['Bek', 'Anna']);
  }
  expect(seen).toEqual(['chess', 'durak', 'checkers']);
  expect(guest.sitting).toBe(3);
  group.end();
  expect(guest.stage).toBe('over');
});

test('with too many people the host picks who plays; the others wait and learn nothing about the game', () => {
  const { group, anna, ali } = three();
  group.pick(chessParty);
  expect(group.mustChoose()).toBe(true);
  expect(group.playing()).toEqual([true, true, false]);
  group.toggle(2); // takes the place of the one picked last
  expect(group.playing()).toEqual([true, false, true]);
  group.start();
  expect(stages(anna, ali)).toEqual(['waits', 'game']);
  expect(anna.guest).toMatchObject({ plays: 'chess', players: ['Bek', 'Ali'], names: ['Bek', 'Anna', 'Ali'] });
  group.table!.source!.act({ from: 52, to: 36 });
  expect(ali.guest.source.current().table.board.turn).toBe('b');
  expect(anna.sent.join()).not.toMatch(/"update"|"table"|"board"/);
  // Whoever waits cannot move for others or ask for another game.
  anna.theirs.send({ t: 'act', game: group.table!.game, action: { from: 12, to: 28 } });
  anna.theirs.send({ t: 'again', game: group.table!.game });
  expect(group.table!.engine.state.board.turn).toBe('b');
  group.toList();
  expect(stages(anna, ali)).toEqual(['lobby', 'lobby']);
  group.pick(durakParty); // now there is room for all
  expect(group.mustChoose()).toBe(false);
  group.start();
  expect(stages(anna, ali)).toEqual(['game', 'game']);
  group.end();
});

test('a third person who comes when a game for two is picked does not push anyone out', () => {
  const group = new Group(me);
  join(group, 'a', 'Anna');
  group.pick(chessParty);
  join(group, 'b', 'Ali');
  expect(group.playing()).toEqual([true, true, false]);
});

test('the start waits when one of the chosen has left', () => {
  const { group, anna } = three();
  join(group, 'c', 'Vali');
  group.pick(chessParty);
  expect(group.canStart()).toBe(true);
  anna.guest.leave();
  expect(group.names()).toEqual(['Bek', 'Ali', 'Vali']);
  expect(group.canStart()).toBe(false);
  group.start();
  expect(group.table).toBeNull();
  group.toggle(2);
  expect(group.canStart()).toBe(true);
});

test('the host can sit out and still runs the game', () => {
  const { group, anna, ali } = three();
  group.pick(chessParty);
  group.toggle(0);
  group.toggle(2);
  expect(group.playing()).toEqual([false, true, true]);
  group.start();
  const table = group.table!;
  expect(table.source).toBeNull();
  expect(table.names()).toEqual(['Anna', 'Ali']);
  expect(anna.guest.source.current().me).toBe(0);
  ali.theirs.close();
  expect(table.missing()).toEqual(['Ali']);
  group.takeOver(1);
  expect(table.missing()).toEqual([]);
  group.again();
  expect(anna.guest.game).toBe(table.game);
  group.toList();
  expect(anna.guest.stage).toBe('lobby');
  expect(group.names()).toEqual(['Bek', 'Anna']); // Ali has left for good
  group.end();
});

test('"play again" asks only those who played', () => {
  const group = Group.resume(
    chessParty,
    { state: nearlyOver, level: 'easy', players: [{ id: 'a', name: 'Anna', kind: 'friend' }, { id: 'b', name: 'Ali', kind: 'friend' }] },
    me,
  );
  const anna = join(group, 'a', 'Anna');
  const ali = join(group, 'b', 'Ali');
  const vali = join(group, 'c', 'Vali'); // comes during the game, and waits
  expect(stages(anna, ali, vali)).toEqual(['game', 'game', 'waits']);
  anna.guest.source.act(mate);
  const table = group.table!;
  expect(table.votes(-1)).toEqual({ asked: false, ready: [], waiting: ['Anna', 'Ali'] });
  const before = table.game;
  anna.guest.again();
  expect(ali.guest.votes?.ready).toEqual(['Anna']);
  ali.guest.again();
  expect(table.game).not.toBe(before);
  expect(vali.guest.stage).toBe('waits');
  group.end();
});

test.each([false, true])('someone who waits may drop out and come back without a pause (over the internet: %s)', (comesBack) => {
  const { group, anna, ali } = three(comesBack);
  group.pick(checkersParty);
  group.start();
  ali.wire.onOnline(false);
  expect(group.table!.missing()).toEqual([]);
  expect(anna.guest.missing).toEqual([]);
  const back = join(group, 'b', 'Ali', comesBack);
  expect(back.guest.stage).toBe('waits');
  expect(group.names()).toEqual(['Bek', 'Anna', 'Ali']);
  group.end();
});

test('whoever left during a game is not on the list after it; whoever is only away over the internet is', () => {
  for (const comesBack of [false, true]) {
    const { group, anna, ali } = three(comesBack);
    group.pick(durakParty);
    group.start();
    anna.guest.leave();
    ali.wire.onOnline(false);
    expect(group.table!.missing()).toEqual(['Anna', 'Ali']);
    group.takeOver(1);
    group.takeOver(2);
    group.toList();
    expect(group.names()).toEqual(comesBack ? ['Bek', 'Ali'] : ['Bek']);
    expect(group.away()).toEqual(comesBack ? [1] : []);
    group.end();
  }
});

test('six people at most, also during a game; a player always gets back in', () => {
  const group = new Group(me);
  const first = join(group, 'a', 'a');
  for (const id of 'bcde') join(group, id, id);
  expect(group.names()).toHaveLength(MOST_PEOPLE);
  expect(join(group, 'z', 'late').guest.stage).toBe('full');
  group.pick(durakParty);
  group.start();
  first.theirs.close();
  expect(join(group, 'z', 'late').guest.stage).toBe('full');
  expect(join(group, 'a', 'a').guest.stage).toBe('game');
  group.end();
});

test('over the internet a newcomer gets the place of someone who is away and does not play', () => {
  const group = new Group(me);
  const friends = [...'abcde'].map((id) => join(group, id, id, true));
  group.pick(chessParty);
  group.start(); // Bek and a
  friends[0].wire.onOnline(false);
  expect(join(group, 'z', 'late', true).guest.stage).toBe('full');
  friends[4].wire.onOnline(false);
  expect(join(group, 'z', 'late', true).guest.stage).toBe('waits');
  expect(group.names()).toEqual(['Bek', 'a', 'b', 'c', 'd', 'late']);
  group.end();
});

test('phones with the previous version get an answer, and the host hears whose it is', () => {
  const group = new Group(me);
  for (const [plays, answer] of [['durak', 'other'], [undefined, 'full']]) {
    const { a, b } = pair();
    const heard: unknown[] = [];
    b.onMessage = (m) => heard.push(m);
    group.welcome(a);
    b.send({ t: 'hello', id: 'a', name: 'Anna', plays });
    expect(heard).toEqual([{ t: answer }]);
    expect(group.outdated).toBe('Anna');
  }
  expect(group.names()).toEqual(['Bek']);
  join(group, 'a', 'Anna'); // she has the new one now
  expect(group.outdated).toBeNull();
});

test('a host with the previous version, or a game this phone does not know, is recognised', () => {
  for (const message of [{ t: 'other' }, { t: 'game', game: 1, names: ['Bek'], missing: [], update: {} }, { t: 'game', plays: 'ludo', game: 1, names: ['Bek'], missing: [], update: {} }, { t: 'waits', plays: 'ludo', names: ['Bek'], players: ['Bek'] }]) {
    const { a, b } = pair();
    const hello: unknown[] = [];
    a.onMessage = (m) => hello.push(m);
    const guest = new Guest(finder(...GAMES), b, { id: 'a', name: 'Anna' });
    expect(hello).toEqual([{ t: 'hello', id: 'a', name: 'Anna', plays: 'group' }]);
    a.send(message);
    // Not to know what the others play does no harm.
    expect(guest.stage).toBe(message.t === 'waits' ? 'waits' : 'other');
  }
});

describe('what is saved', () => {
  const real = () => jest.useRealTimers();

  test('a game under way is kept, with who plays; people come back, also those who waited', async () => {
    real();
    const { group, anna, ali } = three();
    group.online = { code: '123456789', key: 'a'.repeat(32) };
    group.pick(chessParty);
    group.start();
    const { saved } = await loadLast(GAMES);
    expect(saved).toMatchObject({ plays: 'chess', online: group.online, players: [{ id: 'h' }, { id: 'a' }] });
    group.table!.stop();
    const again = Group.resume(chessParty, saved!, me);
    expect(again.online).toEqual(group.online);
    expect(again.table!.missing()).toEqual(['Anna']);
    expect(join(again, 'b', 'Ali').guest.stage).toBe('waits');
    expect(again.table!.missing()).toEqual(['Anna']);
    expect(join(again, 'a', 'Anna').guest.stage).toBe('game');
    expect(again.table!.missing()).toEqual([]);
    again.toList();
    expect((await loadLast(GAMES)).saved).toBeNull();
    again.end();
    [anna, ali].forEach((x) => x.guest.leave());
  });

  test('games and places from the previous version are still found, one after another', async () => {
    real();
    const players = [{ id: 'h', name: 'Bek', kind: 'host' }, { id: 'a', name: 'Anna', kind: 'friend' }];
    const old = { state: { board: newGame(), white: 0 }, level: 'easy', players };
    await save('friends:chess', 1, old);
    await save('friends:checkers', 1, { broken: true });
    await save('online:durak', 1, { code: '123456789' });
    expect(await loadLast(GAMES, 'chess')).toEqual({ saved: { ...old, plays: 'chess' }, place: null });
    expect(await loadLast(GAMES, 'durak')).toMatchObject({ saved: { plays: 'chess' } }); // it has moved
    const anything = (x: unknown): x is unknown => true;
    expect(await load('friends:chess', 1, anything)).toBeNull();
    await forgetGame();
    expect(await loadLast(GAMES)).toEqual({ saved: null, place: { code: '123456789' } });
  });

  test('damaged games are refused', async () => {
    real();
    for (const bad of [null, {}, { plays: 'chess' }, { plays: 'ludo', state: {}, level: 'easy', players: [] }, { plays: 'chess', state: nearlyOver, level: 'x', players: [] }]) {
      await save('friends', 1, bad);
      await save('online', 1, bad);
      expect(await loadLast(GAMES)).toEqual({ saved: null, place: null });
    }
  });
});
