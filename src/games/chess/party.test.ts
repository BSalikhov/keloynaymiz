import { Group } from '@/shared/friends/group';
import { isSavedGame } from '@/shared/friends/saved';
import { join } from '@/shared/friends/testing';

import { sideOf, type Table } from '../duel/party';
import { chessParty } from './party';
import { cellAt, legalMoves, newGame, type Move, type State } from './rules';
import { isSave } from './save';
import { fen, move } from './testing';

function together(side = 'w') {
  const group = new Group({ id: 'h', name: 'Bek' });
  const { guest, theirs } = join(group, [chessParty], 'a', 'Anna');
  group.pick(chessParty);
  group.setChoices({ side });
  group.start();
  const table = group.table!;
  return { group, table, source: table.source!, guest, line: theirs };
}
const start = newGame();

// The computer looks at the clock while it thinks, so that one stays real.
beforeEach(() => jest.useFakeTimers({ doNotFake: ['Date', 'performance'] }));
afterEach(() => jest.useRealTimers());

test('the host picks a side, and sides change for the next game', () => {
  const { group, table, source, guest } = together('b');
  expect(sideOf(source.current(), 0)).toBe('b');
  expect(sideOf(guest.source.current(), 1)).toBe('w');
  group.again();
  expect(sideOf(source.current(), 0)).toBe('w');
});

test('moves go across, only in turn and only legal ones', () => {
  const { group, table, source, guest } = together();
  const board = () => table.engine.state.board;
  guest.source.act(move(start, 'e2e4'));
  expect(board().turn).toBe('w'); // not Anna's turn
  for (const bad of [null, {}, { from: cellAt('e2') }, { from: cellAt('e2'), to: cellAt('e5') }, { ...move(start, 'e2e4'), promote: 'q' }]) {
    source.act(bad as Move);
    expect(board().turn).toBe('w');
  }
  source.act(move(start, 'e2e4'));
  expect(guest.source.current().table.board).toEqual(board());
  guest.source.act(move(guest.source.current().table.board, 'e7e5'));
  expect(source.current().table.board.turn).toBe('w');
});

test('a pawn must become something', () => {
  const board = fen('4k3/P7/8/8/8/8/8/4K3 w - -');
  const played: Move[] = [];
  const runner = chessParty.run({ state: { board, white: 0 }, level: 'easy', isComputer: () => false, onMove: (_, m) => played.push(m) });
  expect(runner.play(0, { from: cellAt('a7'), to: cellAt('a8') })).toBe(false);
  expect(runner.play(0, { from: cellAt('a7'), to: cellAt('a8'), promote: 'n' })).toBe(true);
  expect(played).toHaveLength(1);
});

test('the computer can stand in, and stops thinking when the friend comes back', () => {
  const { group, table, source, line } = together();
  line.close();
  group.takeOver(1);
  source.act(move(start, 'e2e4'));
  jest.advanceTimersByTime(100);
  const { theirs } = join(group, [chessParty], 'a', 'Anna');
  jest.advanceTimersByTime(5000);
  expect(table.engine.state.board.turn).toBe('b'); // it is Anna's move again
  theirs.close();
  group.takeOver(1);
  jest.advanceTimersByTime(5000);
  expect(table.engine.state.board.turn).toBe('w');
  group.end();
});

test('nothing moves after the game is closed while the computer thinks', () => {
  const played: Move[] = [];
  const runner = chessParty.run({
    state: { board: fen('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2Q1RK1 w - -'), white: 0 },
    level: 'hard',
    isComputer: () => true,
    onMove: (_, m) => played.push(m),
  });
  runner.start();
  jest.advanceTimersByTime(252); // it has just begun; much later it might be done, on a busy computer
  runner.stop();
  jest.advanceTimersByTime(5000);
  expect(played).toEqual([]);
});

test('saved tables and games are checked', () => {
  const good: Table<State> = { board: start, white: 1 };
  expect(chessParty.isState(JSON.parse(JSON.stringify(good)))).toBe(true);
  for (const bad of [null, {}, { board: start }, { board: start, white: 2 }, { board: {}, white: 0 }]) expect(chessParty.isState(bad)).toBe(false);
  expect(isSavedGame(chessParty)({ state: good, level: 'easy', players: [] })).toBe(false);
  expect(isSave({ state: start, mode: { kind: 'computer', level: 'hard', human: 'b' } })).toBe(true);
  expect(isSave({ state: start, mode: { kind: 'computer', level: 'hard' } })).toBe(false);
});

test('even a long game fits into one message of the game server', () => {
  // 100 different positions are the most that can come between two pawn moves or captures.
  const seen = Array.from({ length: 101 }, () => start.seen[0]);
  expect(JSON.stringify({ table: { board: { ...start, seen }, white: 0 }, me: 1, move: legalMoves(start)[0] }).length).toBeLessThan(30_000);
});
