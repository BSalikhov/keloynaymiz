import { Guest } from '@/shared/friends/guest';
import { HostRoom, isSavedRoom, roomKey } from '@/shared/friends/room';
import type { Wire } from '@/shared/friends/wire';
import { load } from '@/shared/storage';

import { ROUND_MS, type Update } from './engine';
import { durakParty } from './party';
import { legalActions, type Action } from './rules';
import { deal } from './testing';

const ROOM_KEY = roomKey('durak');
const isSaved = isSavedRoom(durakParty);
const newRoom = () => new HostRoom(durakParty, me);

/** Two ends of a line that copies messages, as a real one would. */
function pair(): [Wire, Wire] {
  const end = (): Wire => ({ send: () => {}, close: () => {}, onMessage: () => {}, onOnline: () => {} });
  const [a, b] = [end(), end()];
  let open = true;
  const join = (from: Wire, to: Wire) => {
    from.send = (m) => {
      if (open) to.onMessage(JSON.parse(JSON.stringify(m)));
    };
    from.close = () => {
      if (!open) return;
      open = false;
      to.onOnline(false);
    };
  };
  join(a, b);
  join(b, a);
  return [a, b];
}

const me = { id: 'host', name: 'Bek' };
function join(room: ReturnType<typeof newRoom>, id: string, name: string) {
  const [h, g] = pair();
  room.welcome(h);
  return { guest: new Guest(durakParty, g, { id, name }), wire: h, theirs: g };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('friends come into the lobby and everyone sees the names', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna').guest;
  const ali = join(room, 'b', 'Ali').guest;
  expect(room.names()).toEqual(['Bek', 'Anna', 'Ali']);
  expect(anna.names).toEqual(['Bek', 'Anna', 'Ali']);
  expect(ali.names).toEqual(anna.names);
  expect(anna.stage).toBe('lobby');
});

test('names are tidied, and two people with one name can be told apart', () => {
  const room = newRoom();
  join(room, 'a', '  Anna  ');
  join(room, 'b', 'Anna');
  join(room, 'c', 'A very long name indeed');
  join(room, 'd', ' ');
  expect(room.names()).toEqual(['Bek', 'Anna', 'Anna 2', 'A very long ', '?']);
});

test('six at most; a seventh is told it is full', () => {
  const room = newRoom();
  for (const id of 'abcde') join(room, id, id);
  expect(join(room, 'f', 'late').guest.stage).toBe('full');
  expect(room.names()).toHaveLength(6);
});

test('the host picks how many play; computers fill the empty seats and friends take their place', () => {
  const room = newRoom();
  room.setSize(4);
  expect(room.names()).toEqual(['Bek', null, null, null]);
  const anna = join(room, 'a', 'Anna').guest;
  join(room, 'b', 'Ali');
  expect(room.names()).toEqual(['Bek', 'Anna', 'Ali', null]);
  expect(room.people()).toBe(3);
  room.setSize(2); // never sends a person away
  expect(room.names()).toEqual(['Bek', 'Anna', 'Ali']);
  join(room, 'c', 'Vali');
  expect(room.names()).toEqual(['Bek', 'Anna', 'Ali', 'Vali']);
  room.setSize(9);
  expect(anna.names).toEqual(['Bek', 'Anna', 'Ali', 'Vali', null, null]);
});

test('passing and who may attack are as the host chose, and stay so in the next game', () => {
  const chosen = (room: ReturnType<typeof newRoom>) => [room.source.current().view.passing, room.source.current().view.neighbours];
  const usual = newRoom();
  usual.setSize(2);
  usual.start('easy');
  expect(chosen(usual)).toEqual([true, true]);
  const room = newRoom();
  room.setSize(2);
  room.start('easy', { passing: 'off', attackers: 'all' });
  expect(chosen(room)).toEqual([false, false]);
  const again = HostRoom.resume(durakParty, { state: room.engine!.state, level: 'easy', players: [{ ...me, kind: 'host' }, { id: '', name: '', kind: 'computer' }] }, me);
  again.again();
  expect(chosen(again)).toEqual([false, false]);
  [usual, room, again].forEach((r) => r.end());
});

test('each phone gets its own cards and nobody else’s', () => {
  const room = newRoom();
  const sent: string[] = [];
  const [h, g] = pair();
  const send = h.send;
  h.send = (m) => {
    sent.push(JSON.stringify(m));
    send(m);
  };
  room.welcome(h);
  const anna = new Guest(durakParty, g, { id: 'a', name: 'Anna' });
  const ali = join(room, 'b', 'Ali').guest;
  room.start('easy');
  const { hands } = room.engine!.state;
  expect(room.source.current().view.hand).toEqual(hands[0]);
  expect(anna.source.current().view.hand).toEqual(hands[1]);
  expect(ali.source.current().view.hand).toEqual(hands[2]);
  expect(sent.join()).not.toMatch(/"hands"|"deck"/);
});

test('a whole game is played to the end across the lines, with a computer in the third seat', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna').guest;
  room.setSize(3);
  room.start('medium');
  const seen: Update[] = [];
  anna.source.listen((u) => seen.push(u));
  for (let n = 0; n < 3000 && room.source.current().end === null; n++) {
    for (const source of [room.source, anna.source]) {
      const { view, end } = source.current();
      const legal = end === null ? legalActions(view) : [];
      if (legal.length) source.act(legal[n % legal.length]);
    }
    jest.advanceTimersByTime(ROUND_MS);
  }
  expect(room.source.current().end).not.toBeNull();
  expect(anna.source.current().end).toEqual(room.source.current().end);
  expect(seen.length).toBeGreaterThan(5);
  expect(seen.some((u) => u.closing)).toBe(true);
  // Another game, on the same lines.
  room.again();
  expect(anna.game).toBe(2);
  expect(anna.source.current().end).toBeNull();
  expect(anna.source.current().view.hand).toHaveLength(6);
});

describe('playing again', () => {
  /** Three people whose game has just ended. */
  function ended() {
    const state = deal(['', 'h9 dK', ''], '', { attacker: 1, defender: 0, turn: 1 });
    const room = HostRoom.resume(durakParty, { state, level: 'easy', players: [{ ...me, kind: 'host' }, { id: 'a', name: 'Anna', kind: 'friend' }, { id: 'b', name: 'Ali', kind: 'friend' }] }, me);
    return { room, anna: join(room, 'a', 'Anna'), ali: join(room, 'b', 'Ali') };
  }

  test('the next game starts once everyone wants it, whoever asks first', () => {
    const { room, anna, ali } = ended();
    const { game } = room;
    anna.guest.again();
    expect(room.votes(0)).toEqual({ asked: false, ready: ['Anna'], waiting: ['Bek', 'Ali'] });
    expect(ali.guest.votes).toEqual({ asked: false, ready: ['Anna'], waiting: ['Bek', 'Ali'] });
    expect(anna.guest.votes).toEqual({ asked: true, ready: ['Anna'], waiting: ['Bek', 'Ali'] });
    room.wantAgain(0);
    anna.guest.again(); // twice is still once
    expect(room.game).toBe(game);
    ali.guest.again();
    expect(room.game).toBe(game + 1);
    expect(ali.guest.source.current().end).toBeNull();
    for (const votes of [room.votes(0), anna.guest.votes, ali.guest.votes]) expect(votes).toBeNull();
    room.end();
  });

  test('the host may start without waiting, and is not held up by someone who left', () => {
    const { room, anna, ali } = ended();
    const { game } = room;
    ali.guest.leave();
    room.wantAgain(0);
    anna.guest.again();
    expect(room.game).toBe(game);
    expect(room.votes(0)?.waiting).toEqual(['Ali']);
    room.again();
    expect(room.game).toBe(game + 1);
    expect(room.missing()).toEqual(['Ali']); // back by a new scan, or the computer plays
    room.end();
  });

  test('someone who comes back still sees who is ready', () => {
    const { room, anna, ali } = ended();
    anna.guest.again();
    ali.theirs.close();
    expect(join(room, 'b', 'Ali').guest.votes?.ready).toEqual(['Anna']);
    room.end();
  });

  test('nobody can ask during a game, for another game, or without a seat', () => {
    const room = newRoom();
    const anna = join(room, 'a', 'Anna');
    room.start('easy');
    anna.guest.again();
    room.wantAgain(0);
    expect(room.game).toBe(1);
    expect(room.votes(0)).toBeNull();
    room.end();
    const over = ended();
    over.anna.theirs.send({ t: 'again', game: 99 });
    over.anna.theirs.send({ t: 'again' });
    expect(over.room.votes(0)?.ready).toEqual([]);
    over.room.end();
  });

  test('against computers alone it starts at once', () => {
    const state = deal(['', 'h9 dK'], '', { attacker: 1, defender: 0, turn: 1 });
    const room = HostRoom.resume(durakParty, { state, level: 'easy', players: [{ ...me, kind: 'host' }, { id: '', name: '', kind: 'computer' }] }, me);
    room.wantAgain(0);
    expect(room.game).toBe(2);
    room.end();
  });
});

test('a friend cannot move for somebody else or play a card they do not have', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna');
  room.start('easy');
  const before = room.engine!.state;
  const other = before.hands[0][0];
  for (const action of [{ type: 'attack', card: other }, { type: 'attack', card: 99 }, { type: 'nonsense' }, null, { type: 'attack', card: 'x' }]) {
    anna.theirs.send({ t: 'act', game: 1, action: action as Action });
  }
  anna.theirs.send({ t: 'act' });
  anna.theirs.send([1, 2]);
  expect(room.engine!.state).toBe(before);
});

test('when a friend drops out the game waits; they come back to the same cards', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna');
  const ali = join(room, 'b', 'Ali').guest;
  room.start('easy');
  const hand = anna.guest.source.current().view.hand;
  anna.theirs.close();
  expect(room.missing()).toEqual(['Anna']);
  expect(ali.missing).toEqual(['Anna']);
  const turn = room.engine!.state.turn;
  const { view } = [room.source, null, ali.source][turn]?.current() ?? { view: null };
  if (view) {
    [room.source, null, ali.source][turn]!.act(legalActions(view)[0]);
    expect(room.engine!.state.turn).toBe(turn); // nothing moves meanwhile
  }
  const back = join(room, 'a', 'Anna').guest;
  expect(room.missing()).toEqual([]);
  expect(ali.missing).toEqual([]);
  expect(back.stage).toBe('game');
  expect(back.source.current().view.hand).toEqual(hand);
  expect(room.names()).toEqual(['Bek', 'Anna', 'Ali']);
});

test('a line that goes quiet and comes back needs no new scan', () => {
  const room = newRoom();
  const { wire } = join(room, 'a', 'Anna');
  room.start('easy');
  wire.onOnline(false);
  expect(room.missing()).toEqual(['Anna']);
  wire.onOnline(true);
  expect(room.missing()).toEqual([]);
});

test('the computer can take over a missing seat, and the friend can take it back', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna');
  room.start('easy');
  anna.theirs.close();
  room.takeOver(1);
  expect(room.missing()).toEqual([]);
  expect(room.names()).toEqual(['Bek', 'Anna 🤖']);
  if (room.engine!.state.turn === 0) room.source.act(legalActions(room.source.current().view)[0]);
  const before = room.engine!.state;
  jest.advanceTimersByTime(3000);
  expect(room.engine!.state).not.toBe(before);
  const back = join(room, 'a', 'Anna').guest;
  expect(back.stage).toBe('game');
  expect(room.names()).toEqual(['Bek', 'Anna']);
});

test('strangers cannot join a game that has begun', () => {
  const room = newRoom();
  join(room, 'a', 'Anna');
  room.start('easy');
  expect(join(room, 'z', 'Zed').guest.stage).toBe('full');
});

test('a friend with the first version of the app, which did not name the game, gets in', () => {
  const room = newRoom();
  const [h, g] = pair();
  room.welcome(h);
  g.send({ t: 'hello', id: 'a', name: 'Anna' });
  expect(room.names()).toEqual(['Bek', 'Anna']);
});

test('someone in a different game is told so', () => {
  const room = newRoom();
  const [h, g] = pair();
  room.welcome(h);
  const guest = new Guest({ ...durakParty, id: 'checkers' }, g, { id: 'a', name: 'Anna' });
  expect(guest.stage).toBe('other');
  expect(room.names()).toEqual(['Bek']);
});

test('in the lobby a friend who leaves is taken off the list', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna');
  anna.guest.leave();
  expect(room.names()).toEqual(['Bek']);
});

test('ending the game tells everyone', () => {
  const room = newRoom();
  const anna = join(room, 'a', 'Anna').guest;
  room.start('easy');
  room.end();
  expect(anna.stage).toBe('over');
});

test('a game is kept when the host’s phone closes, and friends join it again', async () => {
  jest.useRealTimers();
  const room = newRoom();
  join(room, 'a', 'Anna');
  room.start('hard');
  const { state } = room.engine!;
  const saved = await load(ROOM_KEY, 1, isSaved);
  room.engine!.stop();
  const again = HostRoom.resume(durakParty, saved!, me);
  expect(again.missing()).toEqual(['Anna']);
  expect(again.engine!.state).toEqual(state);
  const back = join(again, 'a', 'Anna').guest;
  expect(back.source.current().view.hand).toEqual(state.hands[1]);
  expect(again.missing()).toEqual([]);
  again.end();
  expect(await load(ROOM_KEY, 1, isSaved)).toBeNull();
});

test('damaged saved rooms are refused', () => {
  for (const bad of [null, {}, { state: {}, level: 'easy', players: [] }, { state: null, level: 'x', players: [1] }]) {
    expect(isSaved(bad)).toBe(false);
  }
});
