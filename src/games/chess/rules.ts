// Chess, with all the usual rules. How pieces move is in position.ts.
import { squareName, type Side } from '../duel/mode';
import { fromOf, pack, Position, promotedTo, toOf } from './position';

export type { Side };
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Promotion = 'q' | 'r' | 'b' | 'n';
export type Piece = { id: number; side: Side; kind: Kind; cell: number };
export type State = {
  pieces: Piece[];
  turn: Side;
  /** Rights to castle, as in position.ts. */
  castle: number;
  /** Where a pawn can take en passant now, or null. */
  ep: number | null;
  /** Moves since the last pawn move or capture, counting both sides. */
  quiet: number;
  /** The positions since then, the present one last. */
  seen: string[];
};
export type Move = { from: number; to: number; promote?: Promotion };
export type Why = 'mate' | 'stalemate' | 'repeated' | 'fifty' | 'material';

const KINDS = '.pnbrqk';
export const PROMOTIONS: Promotion[] = ['q', 'r', 'b', 'n'];
const QUIET_LIMIT = 100; // 50 moves each
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';

export const cellAt = (square: string) => (8 - Number(square[1])) * 8 + 'abcdefgh'.indexOf(square[0]);
export const packed = (m: Move) => pack(m.from, m.to, m.promote ? KINDS.indexOf(m.promote) : 0);
const unpacked = (m: number): Move => ({
  from: fromOf(m),
  to: toOf(m),
  ...(promotedTo(m) ? { promote: KINDS[promotedTo(m)] as Promotion } : null),
});

type Placement = Pick<State, 'pieces' | 'turn' | 'castle' | 'ep'>;

function toFen({ pieces, turn, castle, ep }: Placement): string {
  const at = new Map(pieces.map((p) => [p.cell, p.side === 'w' ? p.kind.toUpperCase() : p.kind]));
  const rows = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => at.get(r * 8 + c) ?? '1').join(''));
  const rights = [...'KQkq'].filter((_, i) => castle & (1 << i)).join('');
  return `${rows.join('/')} ${turn} ${rights || '-'} ${ep === null ? '-' : squareName(ep)}`;
}

export const toPosition = (state: Placement) => new Position(toFen(state));

function legal(position: Position): number[] {
  return position.moves().filter((m) => {
    const fine = position.play(m);
    if (fine) position.back();
    return fine;
  });
}

export const legalMoves = (state: State): Move[] => legal(toPosition(state)).map(unpacked);

export const inCheck = (state: State): boolean => toPosition(state).inCheck();

/** Drops the right to take en passant if no legal move uses it: such positions count as the same. */
function settle(position: Position): Position {
  const { ep, cells, turn } = position;
  if (ep === 64 || legal(position).some((m) => toOf(m) === ep && cells[fromOf(m)] === turn)) return position;
  return new Position(position.fen().replace(/\S+$/, '-'));
}

function stateOf(position: Position, pieces: Piece[], quiet: number, seen: string[]): State {
  return {
    pieces,
    turn: position.turn > 0 ? 'w' : 'b',
    castle: position.castle,
    ep: position.ep === 64 ? null : position.ep,
    quiet,
    seen: [...seen, position.fen()],
  };
}

export function stateFrom(fen: string): State {
  const position = settle(new Position(fen));
  const pieces: Piece[] = [];
  position.cells.forEach((v, cell) => {
    if (v) pieces.push({ id: pieces.length, side: v > 0 ? 'w' : 'b', kind: KINDS[Math.abs(v)] as Kind, cell });
  });
  return stateOf(position, pieces, 0, []);
}

export const newGame = () => stateFrom(START);

/** The rook's way when the king castles. */
export function castled({ pieces }: State, { from, to }: Move): { from: number; to: number } | null {
  if (Math.abs(to - from) !== 2 || pieces.find((p) => p.cell === from)?.kind !== 'k') return null;
  return to > from ? { from: to + 1, to: to - 1 } : { from: to - 2, to: to + 1 };
}

/** The cell of the piece that a move takes; en passant it is not where the pawn goes. */
export function takenAt({ pieces, ep }: State, { from, to }: Move): number | null {
  if (pieces.some((p) => p.cell === to)) return to;
  const mover = pieces.find((p) => p.cell === from);
  return mover?.kind === 'p' && to === ep ? (from & 56) + (to & 7) : null;
}

/** `move` must be legal. */
export function applyMove(state: State, move: Move): State {
  const position = toPosition(state);
  position.play(packed(move));
  const taken = takenAt(state, move);
  const rook = castled(state, move);
  const mover = state.pieces.find((p) => p.cell === move.from)!;
  const pieces = state.pieces
    .filter((p) => p.cell !== taken)
    .map((p) => {
      if (p === mover) return { ...p, cell: move.to, kind: move.promote ?? p.kind };
      return p.cell === rook?.from ? { ...p, cell: rook.to } : p;
    });
  const forGood = taken !== null || mover.kind === 'p';
  return stateOf(settle(position), pieces, forGood ? 0 : state.quiet + 1, forGood ? [] : state.seen);
}

/** Whether nobody could ever checkmate with what is left. */
function tooLittle(pieces: Piece[]): boolean {
  const rest = pieces.filter((p) => p.kind !== 'k');
  if (rest.length === 1) return rest[0].kind === 'b' || rest[0].kind === 'n';
  const colorOf = ({ cell }: Piece) => ((cell >> 3) + cell) % 2;
  return rest.every((p) => p.kind === 'b' && colorOf(p) === colorOf(rest[0]));
}

export function outcome(state: State): { winner: Side | 'draw'; why: Why } | null {
  const position = toPosition(state);
  if (legal(position).length === 0) {
    if (!position.inCheck()) return { winner: 'draw', why: 'stalemate' };
    return { winner: state.turn === 'w' ? 'b' : 'w', why: 'mate' };
  }
  if (tooLittle(state.pieces)) return { winner: 'draw', why: 'material' };
  const now = state.seen.at(-1);
  if (state.seen.filter((s) => s === now).length >= 3) return { winner: 'draw', why: 'repeated' };
  return state.quiet >= QUIET_LIMIT ? { winner: 'draw', why: 'fifty' } : null;
}

export const result = (state: State): Side | 'draw' | null => outcome(state)?.winner ?? null;

const FEN = /^([1-8pnbrqk]+\/){7}[1-8pnbrqk]+ [wb] (-|K?Q?k?q?) (-|[a-h][36])$/i;
const isWhole = (n: unknown, below: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < below;

export function isState(x: unknown): x is State {
  const s = x as State | null;
  if (typeof s !== 'object' || s === null) return false;
  if (s.turn !== 'w' && s.turn !== 'b') return false;
  if (!isWhole(s.castle, 16) || !(s.ep === null || isWhole(s.ep, 64))) return false;
  if (!isWhole(s.quiet, Infinity)) return false;
  if (!Array.isArray(s.seen) || !s.seen.every((k) => typeof k === 'string' && FEN.test(k))) return false;
  if (!Array.isArray(s.pieces)) return false;
  const fine = s.pieces.every(
    (p) =>
      typeof p === 'object' &&
      p !== null &&
      Number.isInteger(p.id) &&
      (p.side === 'w' || p.side === 'b') &&
      ['p', 'n', 'b', 'r', 'q', 'k'].includes(p.kind) &&
      isWhole(p.cell, 64) &&
      (p.kind !== 'p' || (p.cell > 7 && p.cell < 56)),
  );
  if (!fine) return false;
  if (new Set(s.pieces.map((p) => p.cell)).size !== s.pieces.length) return false;
  if (new Set(s.pieces.map((p) => p.id)).size !== s.pieces.length) return false;
  if (['w', 'b'].some((side) => s.pieces.filter((p) => p.kind === 'k' && p.side === side).length !== 1)) return false;

  const position = toPosition(s);
  const { cells, castle, turn } = position;
  const home = (king: number, side: number, rights: number) =>
    rights === 0 || (cells[king] === 6 * side && (!(rights & 1) || cells[king + 3] === 4 * side) && (!(rights & 2) || cells[king - 4] === 4 * side));
  if (!home(60, 1, castle & 3) || !home(4, -1, castle >> 2)) return false;
  if (s.ep !== null && (s.ep >> 3 !== (turn > 0 ? 2 : 5) || cells[s.ep] !== 0 || cells[s.ep + 8 * turn] !== -turn)) return false;
  return !position.attacked(position.king(-turn), turn); // nobody can take a king
}
