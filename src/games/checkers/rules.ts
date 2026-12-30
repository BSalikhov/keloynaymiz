// Russian checkers. Cells are 0-63, row by row from the top; white starts at the bottom.

export type Side = 'w' | 'b';
export type Piece = { id: number; side: Side; king: boolean; cell: number };
export type State = { pieces: Piece[]; turn: Side; quiet: number; seen: string[] };
/** `path` is the landing cells in order; `captured` the cells of taken pieces. */
export type Move = { from: number; path: number[]; captured: number[] };

/** 64 numbers: 0 empty, 1 man, 2 king; negative for black. */
export type Board = number[];

const QUIET_LIMIT = 30; // 15 moves each

const ROWS = [-1, -1, 1, 1];
const COLS = [-1, 1, -1, 1];
/** RAYS[cell][direction]: cells outward from `cell`. Directions 0-1 go up, 2-3 down. */
const RAYS: number[][][] = Array.from({ length: 64 }, (_, cell) =>
  ROWS.map((dr, d) => {
    const ray: number[] = [];
    let r = (cell >> 3) + dr;
    let c = (cell & 7) + COLS[d];
    for (; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += COLS[d]) ray.push(r * 8 + c);
    return ray;
  }),
);

const isDark = (cell: number) => ((cell >> 3) + cell) % 2 === 1;
const promotes = (value: number, cell: number) => (value === 1 && cell < 8) || (value === -1 && cell > 55);

export const other = (side: Side): Side => (side === 'w' ? 'b' : 'w');

export function toBoard(state: Pick<State, 'pieces'>): Board {
  const board: Board = new Array(64).fill(0);
  for (const p of state.pieces) board[p.cell] = (p.king ? 2 : 1) * (p.side === 'w' ? 1 : -1);
  return board;
}

/** Every way to take one piece from `cell`. Pieces in `taken` block but cannot be taken again. */
function jumps(board: Board, cell: number, value: number, taken: number[]) {
  const found: { over: number; landings: number[] }[] = [];
  for (const ray of RAYS[cell]) {
    let i = 0;
    if (Math.abs(value) === 2) while (i < ray.length && board[ray[i]] === 0) i++;
    if (i >= ray.length || board[ray[i]] * value >= 0 || taken.includes(ray[i])) continue;
    const over = ray[i];
    const landings: number[] = [];
    for (i++; i < ray.length && board[ray[i]] === 0; i++) {
      landings.push(ray[i]);
      if (Math.abs(value) === 1) break;
    }
    if (landings.length) found.push({ over, landings });
  }
  return found;
}

function addCaptures(board: Board, from: number, cell: number, value: number, path: number[], captured: number[], out: Move[]) {
  for (const { over, landings } of jumps(board, cell, value, captured)) {
    const taken = [...captured, over];
    const options = landings.map((to) => ({ to, value: promotes(value, to) ? value * 2 : value }));
    const going = options.filter((o) => jumps(board, o.to, o.value, taken).length > 0);
    if (going.length) for (const o of going) addCaptures(board, from, o.to, o.value, [...path, o.to], taken, out);
    else for (const o of options) out.push({ from, path: [...path, o.to], captured: taken });
  }
}

export function boardMoves(board: Board, side: Side): Move[] {
  const sign = side === 'w' ? 1 : -1;
  const captures: Move[] = [];
  for (let cell = 0; cell < 64; cell++) {
    const value = board[cell];
    if (value * sign <= 0) continue;
    board[cell] = 0; // the moving piece does not block its own way
    addCaptures(board, cell, cell, value, [], [], captures);
    board[cell] = value;
  }
  if (captures.length) return captures;

  const quiet: Move[] = [];
  for (let from = 0; from < 64; from++) {
    const value = board[from];
    if (value * sign <= 0) continue;
    const king = Math.abs(value) === 2;
    RAYS[from].forEach((ray, d) => {
      if (!king && d < 2 !== (side === 'w')) return;
      for (const to of ray) {
        if (board[to] !== 0) break;
        quiet.push({ from, path: [to], captured: [] });
        if (!king) break;
      }
    });
  }
  return quiet;
}

/** The moving piece's value after the move, counting promotion on the way. */
export const valueAfter = (value: number, move: Move) => (move.path.some((c) => promotes(value, c)) ? value * 2 : value);

export const legalMoves = (state: State): Move[] => boardMoves(toBoard(state), state.turn);

const positionKey = (pieces: Piece[], turn: Side) =>
  turn + toBoard({ pieces }).map((v) => 'BA.ab'[v + 2]).join('');

export function newGame(): State {
  const pieces: Piece[] = [];
  for (let cell = 0; cell < 64; cell++) {
    if (isDark(cell) && (cell < 24 || cell >= 40)) {
      pieces.push({ id: pieces.length, side: cell < 24 ? 'b' : 'w', king: false, cell });
    }
  }
  return { pieces, turn: 'w', quiet: 0, seen: [positionKey(pieces, 'w')] };
}

export function applyMove(state: State, move: Move): State {
  const mover = state.pieces.find((p) => p.cell === move.from)!;
  const value = (mover.king ? 2 : 1) * (mover.side === 'w' ? 1 : -1);
  const pieces = state.pieces
    .filter((p) => !move.captured.includes(p.cell))
    .map((p) => (p === mover ? { ...p, cell: move.path.at(-1)!, king: Math.abs(valueAfter(value, move)) === 2 } : p));
  const turn = other(state.turn);
  const key = positionKey(pieces, turn);
  const irreversible = move.captured.length > 0 || !mover.king;
  return {
    pieces,
    turn,
    quiet: irreversible ? 0 : state.quiet + 1,
    seen: irreversible ? [key] : [...state.seen, key],
  };
}

export function result(state: State): Side | 'draw' | null {
  if (legalMoves(state).length === 0) return other(state.turn);
  if (state.quiet >= QUIET_LIMIT) return 'draw';
  const last = state.seen.at(-1);
  return state.seen.filter((k) => k === last).length >= 3 ? 'draw' : null;
}

export function isState(x: unknown): x is State {
  const s = x as State | null;
  if (typeof s !== 'object' || s === null) return false;
  if (s.turn !== 'w' && s.turn !== 'b') return false;
  if (!Number.isInteger(s.quiet) || s.quiet < 0) return false;
  if (!Array.isArray(s.seen) || !s.seen.every((k) => typeof k === 'string')) return false;
  if (!Array.isArray(s.pieces)) return false;
  const ok = s.pieces.every(
    (p) =>
      typeof p === 'object' &&
      p !== null &&
      Number.isInteger(p.id) &&
      (p.side === 'w' || p.side === 'b') &&
      typeof p.king === 'boolean' &&
      Number.isInteger(p.cell) &&
      p.cell >= 0 &&
      p.cell < 64 &&
      isDark(p.cell),
  );
  return (
    ok &&
    new Set(s.pieces.map((p) => p.cell)).size === s.pieces.length &&
    new Set(s.pieces.map((p) => p.id)).size === s.pieces.length
  );
}
