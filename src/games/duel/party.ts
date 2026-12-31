import type { PartyRules, Runner, RunnerSetup } from '@/shared/friends/party';
import type { TextKey } from '@/shared/i18n';

import type { Level, Side } from './mode';

const COMPUTER_PAUSE_MS = 250; // so its reply does not feel like part of your move

/** The rules of one game, as the parts shared by all board games for two need them. */
export type DuelRules<State extends { turn: Side }, Move> = {
  id: string;
  /** Asks which side to play. */
  sideLabel: TextKey;
  newGame(): State;
  isState(x: unknown): x is State;
  result(state: State): Side | 'draw' | null;
  /** The legal move that is meant, or nothing. `wanted` may come from another phone, so it can be anything. */
  find(state: State, wanted: Move): Move | undefined;
  applyMove(state: State, move: Move): State;
  /** How long the move is shown. */
  showMs(move: Move): number;
  /** The computer's choice, in short stretches of thinking, so that the screen never freezes. */
  think(state: State, level: Level): Iterator<unknown, Move>;
};

/** A position, and which of the two seats plays white. */
export type Table<State> = { board: State; white: number };
export type Update<State, Move> = { table: Table<State>; me: number; move: Move | null };

const seatToMove = (t: Table<{ turn: Side }>) => (t.board.turn === 'w' ? t.white : 1 - t.white);
export const sideOf = ({ table }: { table: { white: number } }, seat: number): Side => (table.white === seat ? 'w' : 'b');

/** Runs one game; what a move does is always worked out here, never believed. */
class DuelRunner<State extends { turn: Side }, Move> implements Runner<Table<State>, Move> {
  state: Table<State>;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private paused = false;
  private running = false;

  constructor(
    private readonly rules: DuelRules<State, Move>,
    private readonly setup: RunnerSetup<Table<State>, Move>,
  ) {
    this.state = setup.state;
  }

  start() {
    this.running = true;
    this.next(0);
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }

  setPaused(paused: boolean) {
    if (paused === this.paused) return; // or news about the players would make the computer start thinking again
    this.paused = paused;
    this.next(0);
  }

  play(seat: number, wanted: Move): boolean {
    const { rules } = this;
    const before = this.state;
    if (this.paused || seatToMove(before) !== seat || rules.result(before.board) !== null) return false;
    const move = rules.find(before.board, wanted);
    if (!move) return false;
    this.state = { ...before, board: rules.applyMove(before.board, move) };
    this.setup.onMove(before, move, this.state, seat);
    this.next(rules.showMs(move));
    return true;
  }

  /** Lets the computer move, once the last move has been shown. */
  private next(shownMs: number) {
    clearTimeout(this.timer);
    const { state, setup, rules } = this;
    const seat = seatToMove(state);
    if (!this.running || this.paused || rules.result(state.board) !== null || !setup.isComputer(seat)) return;
    let thoughts: Iterator<unknown, Move> | undefined;
    const think = () => {
      if (!setup.isComputer(seat)) return; // the friend has come back
      thoughts ??= rules.think(state.board, setup.level);
      const { done, value } = thoughts.next();
      if (done) this.play(seat, value);
      else this.timer = setTimeout(think, 0);
    };
    this.timer = setTimeout(think, shownMs + COMPUTER_PAUSE_MS);
  }
}

export const duelParty = <State extends { turn: Side }, Move>(
  rules: DuelRules<State, Move>,
): PartyRules<Table<State>, Move, Update<State, Move>> => ({
  id: rules.id,
  most: 2,
  computers: false,
  choices: [
    {
      id: 'side',
      label: rules.sideLabel,
      labelFor: 'sideOf',
      options: [
        { value: 'w', label: 'white' },
        { value: 'b', label: 'black' },
        { value: 'random', label: 'randomSide' },
      ],
    },
  ],
  // After the first game the sides change each time.
  deal: (_, { side }, before) => ({
    board: rules.newGame(),
    white: before ? 1 - before.white : side === 'random' ? Math.floor(Math.random() * 2) : side === 'b' ? 1 : 0,
  }),
  isState: (x): x is Table<State> => {
    const t = x as Table<State> | null;
    return typeof t === 'object' && t !== null && rules.isState(t.board) && (t.white === 0 || t.white === 1);
  },
  seats: () => 2,
  isOver: (table) => rules.result(table.board) !== null,
  run: (setup) => new DuelRunner(rules, setup),
  still: (me, table) => ({ table, me, move: null }),
  updateFor: (me, _, move, table) => ({ table, me, move }),
  atRest: (update) => ({ ...update, move: null }),
});
