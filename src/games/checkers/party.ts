import { duelParty, type DuelRules, type Update as DuelUpdate } from '../duel/party';
import { chooseMove } from './ai';
import { applyMove, isState, legalMoves, newGame, result, type Move, type State } from './rules';
import { GAME_ID } from './save';

export const STEP_MS = 180; // a piece slides one step

export type Update = DuelUpdate<State, Move>;

export const checkersRules: DuelRules<State, Move> = {
  id: GAME_ID,
  sideLabel: 'yourSide',
  newGame,
  isState,
  result,
  find: (state, wanted) =>
    legalMoves(state).find(
      (m) => m.from === wanted?.from && m.path.join() === String(wanted.path) && m.captured.join() === String(wanted.captured),
    ),
  applyMove,
  showMs: (move) => move.path.length * STEP_MS,
  // It thinks in one go, which is short enough.
  think: (state, level) => ({ next: () => ({ done: true, value: chooseMove(state, level, Math.random) }) }),
};

export const checkersParty = duelParty(checkersRules);
