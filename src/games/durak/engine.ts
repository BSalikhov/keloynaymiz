import { chooseAction, type Level } from './ai';
import { act, isOut, legalActions, outcome, viewOf, type Action, type State, type View } from './rules';

export const ROUND_MS = 1300; // how long a finished round stays on the table
const THINK_MS = 750;
const FAST_MS = 350; // once every person is out

/** What was on the table when a round ended, before the hands were filled up again. */
export type Closing = { view: View; taken: boolean; defender: number };

/** Everything one seat needs to show after a move, and nothing it may not know. */
export type Update = {
  view: View;
  /** Who moved; null for a position that is just being shown. */
  by: number | null;
  closing: Closing | null;
  end: number | 'draw' | null;
};

export const still = (seat: number, state: State): Update => ({ view: viewOf(state, seat), by: null, closing: null, end: outcome(state) });

export function updateFor(seat: number, before: State, action: Action, after: State): Update {
  const update = { view: viewOf(after, seat), by: before.turn, end: outcome(after) };
  const ended = after.last !== before.last ? after.last : null;
  if (!ended) return { ...update, closing: null };
  const seen = viewOf(before, seat);
  const played = 'card' in action ? action.card : null;
  const view = {
    ...seen,
    table: ended.table,
    hand: seen.hand.filter((c) => c !== played),
    counts: seen.counts.map((n, s) => (played !== null && s === before.turn ? n - 1 : n)),
  };
  return { ...update, closing: { view, taken: ended.taken, defender: ended.defender } };
}

const sameMove = (a: Action, b: Action) => a.type === b.type && (!('card' in a) || !('card' in b) || a.card === b.card);

type Setup = {
  state: State;
  level: Level;
  isComputer(seat: number): boolean;
  onMove(before: State, action: Action, after: State): void;
};

/** Runs one game: checks every move, plays for the computers and keeps the pace. */
export class Engine {
  state: State;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closing = false;
  private paused = false;
  private running = false;

  constructor(private readonly setup: Setup) {
    this.state = setup.state;
  }

  start() {
    this.running = true;
    this.next();
  }

  stop() {
    this.running = false;
    this.closing = false;
    clearTimeout(this.timer);
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.next();
  }

  /** False when it is not that seat's turn or the move is not allowed. */
  play(seat: number, action: Action): boolean {
    const before = this.state;
    if (this.closing || this.paused || before.turn !== seat) return false;
    if (!legalActions(viewOf(before, seat)).some((a) => sameMove(a, action))) return false;
    this.state = act(before, action);
    this.closing = this.state.last !== before.last;
    this.setup.onMove(before, action, this.state);
    this.next();
    return true;
  }

  private next() {
    if (!this.running) return;
    const { state, setup } = this;
    if (this.closing) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.closing = false;
        this.next();
      }, ROUND_MS);
      return;
    }
    clearTimeout(this.timer);
    if (this.paused || outcome(state) !== null || !setup.isComputer(state.turn)) return;
    const people = state.hands.some((_, seat) => !setup.isComputer(seat) && !isOut(state, seat));
    this.timer = setTimeout(
      () => this.play(state.turn, chooseAction(viewOf(state, state.turn), setup.level, Math.random)),
      people ? THINK_MS : FAST_MS,
    );
  }
}
