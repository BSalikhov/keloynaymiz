import type { PartyRules, Runner, RunnerSetup } from '@/shared/friends/party';

import { chooseMove } from './ai';
import { applyMove, isState, legalMoves, newGame, result, type Move, type Side, type State } from './rules';
import { GAME_ID } from './save';

export const STEP_MS = 180; // a piece slides one step
const COMPUTER_PAUSE_MS = 250; // so its reply does not feel like part of your move

/** A position, and which of the two seats plays white. */
export type Table = { board: State; white: number };
export type Update = { table: Table; me: number; move: Move | null };

const seatToMove = (t: Table) => (t.board.turn === 'w' ? t.white : 1 - t.white);
export const sideOf = ({ table }: Pick<Update, 'table'>, seat: number): Side => (table.white === seat ? 'w' : 'b');

/** Runs one game; what a move takes is always worked out here, never believed. */
export class CheckersRunner implements Runner<Table, Move> {
  state: Table;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private paused = false;
  private running = false;

  constructor(private readonly setup: RunnerSetup<Table, Move>) {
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
    this.paused = paused;
    this.next(0);
  }

  play(seat: number, wanted: Move): boolean {
    const before = this.state;
    if (this.paused || seatToMove(before) !== seat || result(before.board) !== null) return false;
    const same = (m: Move) => m.from === wanted?.from && m.path.join() === String(wanted.path) && m.captured.join() === String(wanted.captured);
    const move = legalMoves(before.board).find(same);
    if (!move) return false;
    this.state = { ...before, board: applyMove(before.board, move) };
    this.setup.onMove(before, move, this.state, seat);
    this.next(move.path.length);
    return true;
  }

  /** Lets the computer move, once the `steps` of the last move have been shown. */
  private next(steps: number) {
    clearTimeout(this.timer);
    const { state, setup } = this;
    if (!this.running || this.paused || result(state.board) !== null || !setup.isComputer(seatToMove(state))) return;
    this.timer = setTimeout(
      () => this.play(seatToMove(state), chooseMove(state.board, setup.level, Math.random)),
      steps * STEP_MS + COMPUTER_PAUSE_MS,
    );
  }
}

export const checkersParty: PartyRules<Table, Move, Update> = {
  id: GAME_ID,
  most: 2,
  computers: false,
  choices: [
    {
      id: 'side',
      label: 'yourSide',
      options: [
        { value: 'w', label: 'white' },
        { value: 'b', label: 'black' },
        { value: 'random', label: 'randomSide' },
      ],
    },
  ],
  // After the first game the sides change each time.
  deal: (_, { side }, before) => ({
    board: newGame(),
    white: before ? 1 - before.white : side === 'random' ? Math.floor(Math.random() * 2) : side === 'b' ? 1 : 0,
  }),
  isState: (x): x is Table => {
    const t = x as Table | null;
    return typeof t === 'object' && t !== null && isState(t.board) && (t.white === 0 || t.white === 1);
  },
  seats: () => 2,
  isOver: (table) => result(table.board) !== null,
  run: (setup) => new CheckersRunner(setup),
  still: (me, table) => ({ table, me, move: null }),
  updateFor: (me, _, move, table) => ({ table, me, move }),
  atRest: (update) => ({ ...update, move: null }),
};
