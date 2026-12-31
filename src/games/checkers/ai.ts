import type { Rng } from '@/shared/rng';

import { other, type Level } from '../duel/mode';
import { applyMove, boardMoves, legalMoves, result, toBoard, valueAfter, type Board, type Move, type Side, type State } from './rules';

const WIN = 100_000;
const HARD_MS = 600;
const NODES_PER_LOOK = 128; // how often the clock is read
const EASY_RANDOM = 0.3;

class OutOfTime extends Error {}

function apply(board: Board, move: Move): Board {
  const next = board.slice();
  next[move.from] = 0;
  for (const cell of move.captured) next[cell] = 0;
  next[move.path[move.path.length - 1]] = valueAfter(board[move.from], move);
  return next;
}

/** Positive is good for white. Men gain value as they advance; everyone likes the centre. */
function evaluate(board: Board): number {
  let score = 0;
  for (let cell = 0; cell < 64; cell++) {
    const v = board[cell];
    if (v === 0) continue;
    const row = cell >> 3;
    const col = cell & 7;
    const centre = col > 1 && col < 6 && row > 1 && row < 6 ? 4 : 0;
    if (v === 1) score += 100 + (7 - row) * 3 + centre;
    else if (v === -1) score -= 100 + row * 3 + centre;
    else score += Math.sign(v) * (300 + centre);
  }
  return score;
}

/** Score for the side to move. Past `depth` only captures are followed. */
function search(board: Board, side: Side, depth: number, alpha: number, beta: number, ply: number, look: () => void): number {
  look();
  const moves = boardMoves(board, side);
  if (moves.length === 0) return ply - WIN;
  if (depth <= 0 && moves[0].captured.length === 0) return side === 'w' ? evaluate(board) : -evaluate(board);
  for (const m of moves) {
    const score = -search(apply(board, m), other(side), depth - 1, -beta, -alpha, ply + 1, look);
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return alpha;
}

type Scored = { move: Move; score: number };

function scoreAll(state: State, moves: Move[], depth: number, look: () => void): Scored[] {
  const board = toBoard(state);
  let best = -Infinity;
  const scored = moves.map((move) => {
    const next = applyMove(state, move);
    // A full window below the best score keeps ties exact, so the choice among them is fair.
    const score =
      result(next) === 'draw' ? 0 : -search(apply(board, move), other(state.turn), depth - 1, -Infinity, -(best - 1), 1, look);
    if (score > best) best = score;
    return { move, score };
  });
  return scored.sort((a, b) => b.score - a.score);
}

function pick(scored: Scored[], rng: Rng): Move {
  const ties = scored.filter((s) => s.score === scored[0].score);
  return ties[Math.floor(rng() * ties.length)].move;
}

export function chooseMove(state: State, level: Level, rng: Rng, now: () => number = Date.now): Move {
  const moves = legalMoves(state);
  if (moves.length === 1) return moves[0];
  const noLimit = () => {};

  if (level === 'easy') {
    if (rng() < EASY_RANDOM) return moves[Math.floor(rng() * moves.length)];
    return pick(scoreAll(state, moves, 1, noLimit), rng);
  }
  if (level === 'medium') return pick(scoreAll(state, moves, 4, noLimit), rng);

  const deadline = now() + HARD_MS;
  let nodes = 0;
  const look = () => {
    if (++nodes % NODES_PER_LOOK === 0 && now() > deadline) throw new OutOfTime();
  };
  let best = scoreAll(state, moves, 2, noLimit);
  try {
    for (let depth = 3; depth < 40 && Math.abs(best[0].score) < WIN - 100; depth++) {
      best = scoreAll(state, best.map((s) => s.move), depth, look);
    }
  } catch (e) {
    if (!(e instanceof OutOfTime)) throw e;
  }
  return pick(best, rng);
}
