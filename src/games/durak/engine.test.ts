import { Engine, ROUND_MS, updateFor } from './engine';
import { act, viewOf, type Action, type State } from './rules';
import { card, deal } from './testing';

const attack = (name: string): Action => ({ type: 'attack', card: card(name) });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function engine(state: State, computers: number[]) {
  const moves: { seat: number; action: Action }[] = [];
  const e = new Engine({
    state,
    level: 'medium',
    isComputer: (seat) => computers.includes(seat),
    onMove: (before, action) => moves.push({ seat: before.turn, action }),
  });
  e.start();
  return { e, moves };
}

test('computers play by themselves; people are waited for', () => {
  const { e, moves } = engine(deal(['h6 cA', 'h9 dK'], 's6 c7 c8'), [1]);
  jest.advanceTimersByTime(5000);
  expect(moves).toEqual([]);
  expect(e.play(0, attack('h6'))).toBe(true);
  jest.advanceTimersByTime(1000);
  expect(moves.map((m) => m.seat)).toEqual([0, 1]);
  e.stop();
});

test('only the player whose turn it is may play, and only legal cards', () => {
  const { e, moves } = engine(deal(['h6 cA', 'h9 dK'], ''), []);
  expect(e.play(1, { type: 'beat', card: card('h9') })).toBe(false);
  expect(e.play(0, attack('h9'))).toBe(false);
  expect(e.play(0, { type: 'take' })).toBe(false);
  expect(moves).toEqual([]);
  e.stop();
});

test('nothing can be played while a finished round is on show', () => {
  const { e } = engine(deal(['h6 cA', 'h9 dK', 'd8 c7'], ''), []);
  e.play(0, attack('h6'));
  e.play(1, { type: 'beat', card: card('h9') }); // ends the round: nobody can throw in
  expect(e.play(1, attack('dK'))).toBe(false);
  jest.advanceTimersByTime(ROUND_MS + 10);
  expect(e.play(1, attack('dK'))).toBe(true);
  e.stop();
});

test('a paused game stands still and then goes on', () => {
  const { e, moves } = engine(deal(['h6 cA', 'h9 dK'], 's6 c7 c8'), [1]);
  e.setPaused(true);
  expect(e.play(0, attack('h6'))).toBe(false);
  e.setPaused(false);
  e.play(0, attack('h6'));
  e.setPaused(true);
  jest.advanceTimersByTime(5000);
  expect(moves).toHaveLength(1);
  e.setPaused(false);
  jest.advanceTimersByTime(1000);
  expect(moves).toHaveLength(2);
  e.stop();
});

test('an update shows a seat its own cards only, also at the end of a round', () => {
  const before = act(deal(['h6 cA', 'h9 dK', 'd8 c7'], ''), attack('h6'));
  const beat: Action = { type: 'beat', card: card('h9') };
  const after = act(before, beat);
  for (const seat of [0, 1, 2]) {
    const u = updateFor(seat, before, beat, after);
    expect(u.view).toEqual(viewOf(after, seat));
    expect(u.by).toBe(1);
    expect(u.closing!.view.table).toEqual([{ attack: card('h6'), beat: card('h9') }]);
    expect(u.closing!.view.hand).toEqual(seat === 1 ? [card('dK')] : before.hands[seat]);
    expect(u.closing!.view.counts).toEqual([1, 1, 2]);
    const text = JSON.stringify(u);
    expect(text).not.toContain('"hands"');
    expect(text).not.toContain('"deck"');
  }
});
