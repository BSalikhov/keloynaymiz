import { Guest } from '@/shared/friends/guest';
import { HostRoom, isSavedRoom } from '@/shared/friends/room';
import type { Wire } from '@/shared/friends/wire';

import { sideOf, type Table } from '../duel/party';
import { checkersParty } from './party';
import { legalMoves, newGame, type Move, type State } from './rules';
import { cellOf, pos } from './testing';

const me = { id: 'h', name: 'Bek' };

function pair(): [Wire, Wire] {
  const end = (): Wire => ({ send: () => {}, close: () => {}, onMessage: () => {}, onOnline: () => {} });
  const [a, b] = [end(), end()];
  a.send = (m) => b.onMessage(JSON.parse(JSON.stringify(m)));
  b.send = (m) => a.onMessage(JSON.parse(JSON.stringify(m)));
  a.close = () => b.onOnline(false);
  b.close = () => a.onOnline(false);
  return [a, b];
}
function together(side: string) {
  const room = new HostRoom(checkersParty, me);
  const [h, g] = pair();
  room.welcome(h);
  const guest = new Guest(checkersParty, g, { id: 'a', name: 'Anna' });
  room.start('easy', { side });
  return { room, guest, line: g };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the host picks a side, and sides change for the next game', () => {
  const { room, guest } = together('b');
  expect(sideOf(room.source.current(), 0)).toBe('b');
  expect(sideOf(guest.source.current(), 1)).toBe('w');
  room.again();
  expect(sideOf(room.source.current(), 0)).toBe('w');
  expect(sideOf(guest.source.current(), 1)).toBe('b');
});

test('random gives either side', () => {
  const seen = new Set(Array.from({ length: 60 }, () => checkersParty.deal(2, { side: 'random' }, null).white));
  expect(seen).toEqual(new Set([0, 1]));
});

test('moves go across, only in turn and only legal ones', () => {
  const { room, guest } = together('w');
  const [first] = legalMoves(newGame());
  guest.source.act(first);
  expect(room.engine!.state.board.turn).toBe('w'); // not Anna's turn
  room.source.act({ from: 0, path: [1], captured: [] });
  room.source.act(null as unknown as Move);
  room.source.act({ from: first.from } as Move);
  expect(room.engine!.state.board.turn).toBe('w');
  room.source.act(first);
  expect(guest.source.current().table.board.turn).toBe('b');
  guest.source.act(legalMoves(guest.source.current().table.board)[0]);
  expect(room.source.current().table.board.turn).toBe('w');
});

test('a friend cannot claim captures that are not there', () => {
  const { room } = together('w');
  const [first] = legalMoves(newGame());
  room.source.act({ ...first, captured: [cellOf('b6')] });
  expect(room.engine!.state.board.pieces).toHaveLength(24);
});

test('only two can play', () => {
  const { room } = together('w');
  expect(room.isFull()).toBe(true);
});

test('the computer can stand in, after the last move has been shown', () => {
  const { room, line } = together('w');
  line.close();
  expect(room.missing()).toEqual(['Anna']);
  room.takeOver(1);
  room.source.act(legalMoves(newGame())[0]);
  jest.advanceTimersByTime(200);
  expect(room.engine!.state.board.turn).toBe('b');
  jest.advanceTimersByTime(2000);
  expect(room.engine!.state.board.turn).toBe('w');
  room.end();
});

test('saved tables are checked', () => {
  const good: Table<State> = { board: newGame(), white: 1 };
  expect(checkersParty.isState(JSON.parse(JSON.stringify(good)))).toBe(true);
  for (const bad of [null, {}, { board: newGame() }, { board: newGame(), white: 2 }, { board: {}, white: 0 }]) {
    expect(checkersParty.isState(bad)).toBe(false);
  }
  expect(isSavedRoom(checkersParty)({ state: good, level: 'easy', players: [] })).toBe(false);
});

test('the runner waits for a long capture to be shown before the computer answers', () => {
  const moves: Move[] = [];
  const board = pos('w', 'c3', 'd4 f6 a7');
  const runner = checkersParty.run({
    state: { board, white: 0 },
    level: 'easy',
    isComputer: (seat) => seat === 1,
    onMove: (_, move) => moves.push(move),
  });
  runner.start();
  runner.play(0, legalMoves(board)[0]);
  jest.advanceTimersByTime(500);
  expect(moves).toHaveLength(1);
  jest.advanceTimersByTime(400);
  expect(moves).toHaveLength(2);
  runner.stop();
});
