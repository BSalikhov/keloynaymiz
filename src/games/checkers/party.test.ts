import { Group } from '@/shared/friends/group';
import { isSavedGame } from '@/shared/friends/saved';
import { join } from '@/shared/friends/testing';

import { sideOf, type Table } from '../duel/party';
import { checkersParty } from './party';
import { legalMoves, newGame, type Move, type State } from './rules';
import { cellOf, pos } from './testing';

const me = { id: 'h', name: 'Bek' };

function together(side: string) {
  const group = new Group(me);
  const { guest, theirs } = join(group, [checkersParty], 'a', 'Anna');
  group.pick(checkersParty);
  group.setChoices({ side });
  group.start();
  const table = group.table!;
  return { group, table, source: table.source!, guest, line: theirs };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the host picks a side, and sides change for the next game', () => {
  const { group, table, source, guest } = together('b');
  expect(sideOf(source.current(), 0)).toBe('b');
  expect(sideOf(guest.source.current(), 1)).toBe('w');
  group.again();
  expect(sideOf(source.current(), 0)).toBe('w');
  expect(sideOf(guest.source.current(), 1)).toBe('b');
});

test('random gives either side', () => {
  const seen = new Set(Array.from({ length: 60 }, () => checkersParty.deal(2, { side: 'random' }, null).white));
  expect(seen).toEqual(new Set([0, 1]));
});

test('moves go across, only in turn and only legal ones', () => {
  const { group, table, source, guest } = together('w');
  const [first] = legalMoves(newGame());
  guest.source.act(first);
  expect(table.engine.state.board.turn).toBe('w'); // not Anna's turn
  source.act({ from: 0, path: [1], captured: [] });
  source.act(null as unknown as Move);
  source.act({ from: first.from } as Move);
  expect(table.engine.state.board.turn).toBe('w');
  source.act(first);
  expect(guest.source.current().table.board.turn).toBe('b');
  guest.source.act(legalMoves(guest.source.current().table.board)[0]);
  expect(source.current().table.board.turn).toBe('w');
});

test('a friend cannot claim captures that are not there', () => {
  const { group, table, source } = together('w');
  const [first] = legalMoves(newGame());
  source.act({ ...first, captured: [cellOf('b6')] });
  expect(table.engine.state.board.pieces).toHaveLength(24);
});

test('only two can play', () => {
  const { group, table, source } = together('w');
  expect(group.mustChoose()).toBe(false);
  join(group, [checkersParty], 'b', 'Ali');
  expect(group.mustChoose()).toBe(true);
});

test('the computer can stand in, after the last move has been shown', () => {
  const { group, table, source, line } = together('w');
  line.close();
  expect(table.missing()).toEqual(['Anna']);
  group.takeOver(1);
  source.act(legalMoves(newGame())[0]);
  jest.advanceTimersByTime(200);
  expect(table.engine.state.board.turn).toBe('b');
  jest.advanceTimersByTime(2000);
  expect(table.engine.state.board.turn).toBe('w');
  group.end();
});

test('saved tables are checked', () => {
  const good: Table<State> = { board: newGame(), white: 1 };
  expect(checkersParty.isState(JSON.parse(JSON.stringify(good)))).toBe(true);
  for (const bad of [null, {}, { board: newGame() }, { board: newGame(), white: 2 }, { board: {}, white: 0 }]) {
    expect(checkersParty.isState(bad)).toBe(false);
  }
  expect(isSavedGame(checkersParty)({ state: good, level: 'easy', players: [] })).toBe(false);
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
