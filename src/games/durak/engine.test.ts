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
    onMove: (_before, action, _after, seat) => moves.push({ seat, action }),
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
  e.play(1, { type: 'beat', card: card('h9') });
  e.play(0, { type: 'pass' });
  e.play(2, { type: 'pass' }); // ends the round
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
  // Everything is beaten, and the last attacker says done.
  const before = [attack('h6'), { type: 'beat', card: card('h9') } as Action, { type: 'pass' } as Action].reduce((s, a) => act(s, a), deal(['h6 cA', 'h9 dK', 'd8 c7'], ''));
  const pass: Action = { type: 'pass' };
  const after = act(before, pass);
  for (const seat of [0, 1, 2]) {
    const u = updateFor(seat, before, pass, after, 2);
    expect(u.view).toEqual(viewOf(after, seat));
    expect(u.by).toBe(2);
    expect(u.closing!.view.table).toEqual([{ attack: card('h6'), beat: card('h9') }]);
    expect(u.closing!.view.hand).toEqual(before.hands[seat]);
    expect(u.closing!.view.counts).toEqual([1, 1, 2]);
    const text = JSON.stringify(u);
    expect(text).not.toContain('"hands"');
    expect(text).not.toContain('"deck"');
  }
});

test('a person must say done; computers with nothing to add go on by themselves', () => {
  const { e, moves } = engine(deal(['h6 cA', 'h9 dK', 'd8 c7', 's9 c8'], 's6 s7 s8'), [1, 2, 3]);
  e.play(0, attack('h6'));
  jest.advanceTimersByTime(60000);
  expect(moves.map((m) => m.seat)).toEqual([0, 1]);
  expect(e.state.turn).toBe(0);
  e.play(0, { type: 'pass' });
  jest.advanceTimersByTime(1000);
  expect(e.state.table).toEqual([]);
  e.stop();
});

test('people who attack second are waited for too', () => {
  const { e } = engine(deal(['h6 cA', 'h9 dK', 'd8 c7'], 's6 s7 s8'), [0, 1]);
  jest.advanceTimersByTime(60000);
  expect(e.state.table.length).toBeGreaterThan(0);
  expect(e.state.turn).toBe(2);
  e.stop();
});

describe('throwing in while the defender thinks', () => {
  const deck = 's6 c7 c8 c10';

  test('both can play at the same moment, in either order, and each card goes once', () => {
    for (const first of ['attacker', 'defender']) {
      const { e } = engine(deal(['h6 d6 cA', 'h9 d9 dK'], deck), []);
      e.play(0, attack('h6'));
      const add = () => e.play(0, attack('d6'));
      const beat = () => e.play(1, { type: 'beat', card: card('h9') });
      expect((first === 'attacker' ? [add, beat] : [beat, add]).map((f) => f())).toEqual([true, true]);
      expect(add()).toBe(false);
      expect(beat()).toBe(false);
      expect(e.state.table).toEqual([{ attack: card('h6'), beat: card('h9') }, { attack: card('d6'), beat: null }]);
      e.stop();
    }
  });

  test('a computer defender leaves a person with a fitting card time to add it', () => {
    const { e, moves } = engine(deal(['h6 d6 cA', 'h9 d9 dK'], deck), [1]);
    e.play(0, attack('h6'));
    jest.advanceTimersByTime(1200);
    expect(e.play(0, attack('d6'))).toBe(true);
    jest.advanceTimersByTime(1200);
    expect(moves.map((m) => m.seat)).toEqual([0, 0, 1]); // nothing more fits, so it goes on at once
    e.stop();
  });

  test('it does not wait for someone who is done', () => {
    const { e, moves } = engine(deal(['h6 d6 cA', 'h9 d9 dK'], deck), [1]);
    e.play(0, attack('h6'));
    e.play(0, { type: 'pass' });
    jest.advanceTimersByTime(1000);
    expect(moves.map((m) => m.seat)).toEqual([0, 0, 1]);
    e.stop();
  });

  test('computers add to a person’s trouble one card at a time, and then wait', () => {
    const { e, moves } = engine(deal(['h9 hK d10 dK', 'h6 d6 cA', 'c6 cQ dA'], deck, { attacker: 1, defender: 0, turn: 1, limit: 4 }), [1, 2]);
    const seen: number[] = [];
    for (let ms = 0; ms < 20000; ms += 100) {
      jest.advanceTimersByTime(100);
      if (e.state.table.length > seen.length) seen.push(ms);
    }
    expect(moves.map((m) => m.seat)).toEqual([1, 1, 1, 2, 2].slice(0, moves.length));
    expect(e.state.table).toHaveLength(3);
    seen.slice(1).forEach((ms, i) => expect(ms - seen[i]).toBeGreaterThanOrEqual(1400));
    expect(e.state.turn).toBe(0);
    e.stop();
  });

  test('an update says who really played', () => {
    const before = act(deal(['h6 d6 cA', 'h9 d9 dK'], deck), attack('h6'));
    const u = updateFor(1, before, attack('d6'), act(before, attack('d6'), 0), 0);
    expect(u.by).toBe(0);
    expect(u.view.counts).toEqual([1, 3]);
  });
});
