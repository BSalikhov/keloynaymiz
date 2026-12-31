import { duelParty, type DuelRules, type Update as DuelUpdate } from '../duel/party';
import { think } from './ai';
import { applyMove, isState, legalMoves, newGame, result, type Move, type State } from './rules';
import { GAME_ID } from './save';

export const MOVE_MS = 220;

export type Update = DuelUpdate<State, Move>;

export const chessRules: DuelRules<State, Move> = {
  id: GAME_ID,
  sideLabel: 'yourColor',
  newGame,
  isState,
  result,
  find: (state, wanted) => legalMoves(state).find((m) => m.from === wanted?.from && m.to === wanted.to && m.promote === wanted.promote),
  applyMove,
  showMs: () => MOVE_MS,
  think: (state, level) => think(state, level, Math.random),
};

export const chessParty = duelParty(chessRules);
