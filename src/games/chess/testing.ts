import { cellAt, legalMoves, stateFrom, type Move, type State } from './rules';

/** A position in the usual notation (FEN). */
export const fen = stateFrom;

/** The legal move written like e2e4 or e7e8q. */
export function move(state: State, text: string): Move {
  const [from, to] = [cellAt(text.slice(0, 2)), cellAt(text.slice(2, 4))];
  const found = legalMoves(state).find((m) => m.from === from && m.to === to && (m.promote ?? '') === text.slice(4));
  if (!found) throw new Error(`${text} is not legal`);
  return found;
}

/** A clock that jumps at every look, so "hard" thinks briefly and always the same amount. */
export function fastClock(step = 20) {
  let ms = 0;
  return () => (ms += step);
}
