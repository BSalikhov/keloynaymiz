import type { Runner, RunnerSetup } from '@/shared/friends/party';

import { chooseAction } from './ai';
import { act, isOut, legalActions, outcome, viewOf, type Action, type State, type View } from './rules';

export const ROUND_MS = 1300; // how long a finished round stays on the table
const THINK_MS = 750;
const DONE_MS = 250; // a computer with nothing to add says so at once
const LINGER_MS = 1700; // a defending computer leaves a person this long to throw in more
const EXTRA_MS = 1500; // between cards that computers throw in while a person thinks
const BRIEF_MS = 60; // "hard" thinks no longer while a person is moving cards, or the screen would stick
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

export function updateFor(seat: number, before: State, action: Action, after: State, by: number): Update {
  const update = { view: viewOf(after, seat), by, end: outcome(after) };
  const ended = after.last !== before.last ? after.last : null;
  if (!ended) return { ...update, closing: null };
  const seen = viewOf(before, seat);
  const played = 'card' in action ? action.card : null;
  const view = {
    ...seen,
    table: ended.table,
    hand: seen.hand.filter((c) => c !== played),
    counts: seen.counts.map((n, s) => (played !== null && s === by ? n - 1 : n)),
  };
  return { ...update, closing: { view, taken: ended.taken, defender: ended.defender } };
}

const sameMove = (a: Action, b: Action) => a.type === b.type && (!('card' in a) || !('card' in b) || a.card === b.card);

/** Runs one game: checks every move, plays for the computers and keeps the pace. */
export class Engine implements Runner<State, Action> {
  state: State;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closing = false;
  private paused = false;
  private running = false;

  constructor(private readonly setup: RunnerSetup<State, Action>) {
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

  play(seat: number, action: Action): boolean {
    const before = this.state;
    if (this.closing || this.paused) return false;
    if (!legalActions(viewOf(before, seat)).some((a) => sameMove(a, action))) return false;
    this.state = act(before, action, seat);
    this.closing = this.state.last !== before.last;
    this.setup.onMove(before, action, this.state, seat);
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
    if (this.paused || outcome(state) !== null) return;
    const options = state.hands.map((_, seat) => legalActions(viewOf(state, seat)));
    const isPerson = (seat: number) => !setup.isComputer(seat);
    // Whoever the game waits for goes first; then the one who started the round, then the other attackers.
    const seat = [state.turn, state.attacker, ...options.keys()].find((s) => options[s].length > 0 && !isPerson(s));
    if (seat === undefined) return;
    const personMoves = options.some((list, s) => isPerson(s) && list.length > 0);
    const personAdds = options.some((list, s) => isPerson(s) && list.some((a) => a.type === 'attack'));
    const watched = state.hands.some((_, s) => isPerson(s) && !isOut(state, s));
    const onlyDone = options[seat].length === 1 && options[seat][0].type === 'pass';
    const wait = onlyDone ? DONE_MS : !watched ? FAST_MS : seat !== state.turn ? EXTRA_MS : seat === state.defender && personAdds ? LINGER_MS : THINK_MS;
    this.timer = setTimeout(
      () => this.play(seat, chooseAction(viewOf(state, seat), setup.level, Math.random, Date.now, personMoves ? BRIEF_MS : undefined)),
      wait,
    );
  }
}
