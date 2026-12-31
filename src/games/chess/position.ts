// The board as plain numbers, made for speed: the rules and the computer player both stand on it.
// Cells are 0-63, row by row from the top; white starts at the bottom.
import { squareName } from '../duel/mode';

/** Pieces are 1-6 for white and the same below zero for black; 0 is an empty square. */
export const [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] = [1, 2, 3, 4, 5, 6];
const LETTERS = '.pnbrqk';

/** A move in one number: from, to, and what a pawn becomes. */
export const pack = (from: number, to: number, promote = 0) => from | (to << 6) | (promote << 12);
export const fromOf = (m: number) => m & 63;
export const toOf = (m: number) => (m >> 6) & 63;
export const promotedTo = (m: number) => m >> 12;

/** Cells reached from each cell by steps of (row, column). */
const steps = (by: number[][], far: boolean): number[][][] =>
  Array.from({ length: 64 }, (_, cell) =>
    by.map(([dr, dc]) => {
      const ray: number[] = [];
      let r = (cell >> 3) + dr;
      let c = (cell & 7) + dc;
      for (; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) {
        ray.push(r * 8 + c);
        if (!far) break;
      }
      return ray;
    }),
  );
const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const SLANTED = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const JUMPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];

const KNIGHT_TO = steps(JUMPS, false).map((rays) => rays.flat());
const KING_TO = steps([...STRAIGHT, ...SLANTED], false).map((rays) => rays.flat());
const ROOK_RAYS = steps(STRAIGHT, true).map((rays) => rays.filter((r) => r.length));
const BISHOP_RAYS = steps(SLANTED, true).map((rays) => rays.filter((r) => r.length));
const QUEEN_RAYS = ROOK_RAYS.map((rays, cell) => [...rays, ...BISHOP_RAYS[cell]]);

/** Rights to castle: white short 1, long 2; black short 4, long 8. A move from or to these cells ends them. */
const KEEPS = new Uint8Array(64).fill(15);
KEEPS[60] = 12;
KEEPS[63] = 14;
KEEPS[56] = 13;
KEEPS[4] = 3;
KEEPS[7] = 11;
KEEPS[0] = 7;
const RIGHTS = 'KQkq';

// A position is told apart by two random numbers, changed a little with every move.
let seed = 20261231;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) | 0;
};
const table = (size: number) => Int32Array.from({ length: size }, random);
const [PIECE_LO, PIECE_HI] = [table(13 * 64), table(13 * 64)];
const [CASTLE_LO, CASTLE_HI] = [table(16), table(16)];
const [EP_LO, EP_HI] = [table(65), table(65)]; // the last one: nothing to take
const [TURN_LO, TURN_HI] = [random(), random()];

const KEPT = 7; // numbers kept for taking one move back

export class Position {
  readonly cells = new Int8Array(64);
  turn: 1 | -1 = 1;
  castle = 0;
  /** Where a pawn may take en passant, or 64. Set only if an enemy pawn stands ready. */
  ep = 64;
  lo = 0;
  hi = 0;
  private whiteKing = -1;
  private blackKing = -1;
  private readonly past: number[] = [];

  constructor(fen: string) {
    const [board, turn, castle, ep] = fen.split(' ');
    let cell = 0;
    for (const letter of board) {
      if (letter === '/') continue;
      const piece = LETTERS.indexOf(letter.toLowerCase());
      if (piece < 1) cell += Number(letter) || 0;
      else if (cell < 64) this.put(cell++, letter === LETTERS[piece] ? -piece : piece);
    }
    this.turn = turn === 'b' ? -1 : 1;
    if (this.turn < 0) this.flip();
    this.castle = [...RIGHTS].reduce((sum, r, i) => sum | (castle?.includes(r) ? 1 << i : 0), 0);
    this.ep = ep && ep !== '-' ? 'abcdefgh'.indexOf(ep[0]) + (8 - Number(ep[1])) * 8 : 64;
    this.lo ^= CASTLE_LO[this.castle] ^ EP_LO[this.ep];
    this.hi ^= CASTLE_HI[this.castle] ^ EP_HI[this.ep];
  }

  /** The same position gives the same text; it is the beginning of the usual notation. */
  fen(): string {
    let board = '';
    for (let cell = 0, empty = 0; cell < 64; cell++) {
      const v = this.cells[cell];
      if (v === 0) empty++;
      if (empty && (v !== 0 || cell % 8 === 7)) {
        board += empty;
        empty = 0;
      }
      if (v !== 0) board += v > 0 ? LETTERS[v].toUpperCase() : LETTERS[-v];
      if (cell % 8 === 7 && cell < 63) board += '/';
    }
    const castle = [...RIGHTS].filter((_, i) => this.castle & (1 << i)).join('') || '-';
    return `${board} ${this.turn > 0 ? 'w' : 'b'} ${castle} ${this.ep === 64 ? '-' : squareName(this.ep)}`;
  }

  /** One number that stands for the position. */
  key = () => this.lo * 0x200000 + (this.hi >>> 11);

  king = (side: number) => (side > 0 ? this.whiteKing : this.blackKing);
  inCheck = () => this.attacked(this.king(this.turn), -this.turn);

  attacked(cell: number, by: number): boolean {
    const { cells } = this;
    // Pawns of white stand below what they attack.
    const row = (cell >> 3) + by;
    const col = cell & 7;
    if (row >= 0 && row < 8 && ((col > 0 && cells[row * 8 + col - 1] === by) || (col < 7 && cells[row * 8 + col + 1] === by))) return true;
    for (const c of KNIGHT_TO[cell]) if (cells[c] === by * KNIGHT) return true;
    for (const c of KING_TO[cell]) if (cells[c] === by * KING) return true;
    return this.seenAlong(ROOK_RAYS[cell], by * ROOK, by * QUEEN) || this.seenAlong(BISHOP_RAYS[cell], by * BISHOP, by * QUEEN);
  }

  private seenAlong(rays: number[][], piece: number, queen: number): boolean {
    const { cells } = this;
    for (const ray of rays) {
      for (let i = 0; i < ray.length; i++) {
        const v = cells[ray[i]];
        if (v === 0) continue;
        if (v === piece || v === queen) return true;
        break;
      }
    }
    return false;
  }

  /** Every move the pieces can make; `play` refuses those that leave the own king in check. */
  moves(onlyForcing = false): number[] {
    const { cells, turn } = this;
    const out: number[] = [];
    for (let from = 0; from < 64; from++) {
      const piece = cells[from] * turn;
      if (piece <= 0) continue;
      if (piece === PAWN) {
        this.pawnMoves(from, onlyForcing, out);
      } else if (piece === KNIGHT || piece === KING) {
        for (const to of (piece === KNIGHT ? KNIGHT_TO : KING_TO)[from]) {
          const there = cells[to] * turn;
          if (there < 0 || (there === 0 && !onlyForcing)) out.push(pack(from, to));
        }
      } else {
        for (const ray of (piece === ROOK ? ROOK_RAYS : piece === BISHOP ? BISHOP_RAYS : QUEEN_RAYS)[from]) {
          for (let i = 0; i < ray.length; i++) {
            const there = cells[ray[i]] * turn;
            if (there < 0 || (there === 0 && !onlyForcing)) out.push(pack(from, ray[i]));
            if (there !== 0) break;
          }
        }
      }
    }
    if (!onlyForcing) this.castling(out);
    return out;
  }

  private pawnMoves(from: number, onlyForcing: boolean, out: number[]) {
    const { cells, turn, ep } = this;
    const ahead = from - 8 * turn;
    const last = turn > 0 ? 0 : 7;
    const add = (to: number) => {
      if (to >> 3 !== last) return void out.push(pack(from, to));
      out.push(pack(from, to, QUEEN), pack(from, to, ROOK), pack(from, to, BISHOP), pack(from, to, KNIGHT));
    };
    if (cells[ahead] === 0 && (!onlyForcing || ahead >> 3 === last)) {
      add(ahead);
      const home = turn > 0 ? 6 : 1;
      if (from >> 3 === home && cells[ahead - 8 * turn] === 0) out.push(pack(from, ahead - 8 * turn));
    }
    const col = from & 7;
    if (col > 0 && (cells[ahead - 1] * turn < 0 || ahead - 1 === ep)) add(ahead - 1);
    if (col < 7 && (cells[ahead + 1] * turn < 0 || ahead + 1 === ep)) add(ahead + 1);
  }

  private castling(out: number[]) {
    const { cells, turn } = this;
    const rights = turn > 0 ? this.castle & 3 : this.castle >> 2;
    if (rights === 0) return;
    const king = turn > 0 ? 60 : 4;
    if (this.attacked(king, -turn)) return;
    if (rights & 1 && !cells[king + 1] && !cells[king + 2] && !this.attacked(king + 1, -turn)) out.push(pack(king, king + 2));
    if (rights & 2 && !cells[king - 1] && !cells[king - 2] && !cells[king - 3] && !this.attacked(king - 1, -turn))
      out.push(pack(king, king - 2));
  }

  /** Plays one of `moves()`. False, and nothing has changed, if the own king could then be taken. */
  play(m: number): boolean {
    const { cells, turn, ep } = this;
    const from = fromOf(m);
    const to = toOf(m);
    const piece = cells[from];
    const pawn = piece === turn;
    this.past.push(m, piece, cells[to], this.castle, ep, this.lo, this.hi);

    this.put(from, 0);
    this.put(to, promotedTo(m) ? promotedTo(m) * turn : piece);
    if (pawn && to === ep) this.put(to + 8 * turn, 0);
    if (piece === KING * turn && Math.abs(to - from) === 2) {
      this.put(to > from ? to + 1 : to - 2, 0);
      this.put(to > from ? to - 1 : to + 1, ROOK * turn);
    }

    const castle = this.castle & KEEPS[from] & KEEPS[to];
    let next = 64;
    if (pawn && Math.abs(to - from) === 16) {
      const col = to & 7;
      if ((col > 0 && cells[to - 1] === -turn) || (col < 7 && cells[to + 1] === -turn)) next = (from + to) >> 1;
    }
    this.lo ^= CASTLE_LO[this.castle] ^ CASTLE_LO[castle] ^ EP_LO[ep] ^ EP_LO[next];
    this.hi ^= CASTLE_HI[this.castle] ^ CASTLE_HI[castle] ^ EP_HI[ep] ^ EP_HI[next];
    this.castle = castle;
    this.ep = next;
    this.flip();
    this.turn = -turn as 1 | -1;
    if (!this.attacked(this.king(turn), -turn)) return true;
    this.back();
    return false;
  }

  /** Takes the last move back. */
  back() {
    const { past, cells } = this;
    const at = past.length - KEPT;
    const m = past[at];
    const turn = -this.turn as 1 | -1;
    const from = fromOf(m);
    const to = toOf(m);
    const piece = past[at + 1];
    this.turn = turn;
    this.castle = past[at + 3];
    this.ep = past[at + 4];
    this.put(to, past[at + 2]);
    this.put(from, piece);
    if (piece === turn && to === this.ep) cells[to + 8 * turn] = -turn;
    if (piece === KING * turn && Math.abs(to - from) === 2) {
      cells[to > from ? to + 1 : to - 2] = ROOK * turn;
      cells[to > from ? to - 1 : to + 1] = 0;
    }
    this.lo = past[at + 5];
    this.hi = past[at + 6];
    past.length = at;
  }

  /** Lets the other side move twice; `unpass` takes it back. Only for the computer's thinking. */
  pass() {
    this.past.push(this.ep, this.lo, this.hi);
    this.lo ^= EP_LO[this.ep] ^ EP_LO[64];
    this.hi ^= EP_HI[this.ep] ^ EP_HI[64];
    this.ep = 64;
    this.flip();
    this.turn = -this.turn as 1 | -1;
  }

  unpass() {
    const { past } = this;
    this.hi = past.pop()!;
    this.lo = past.pop()!;
    this.ep = past.pop()!;
    this.turn = -this.turn as 1 | -1;
  }

  private flip() {
    this.lo ^= TURN_LO;
    this.hi ^= TURN_HI;
  }

  private put(cell: number, piece: number) {
    const old = this.cells[cell];
    this.cells[cell] = piece;
    if (old) {
      this.lo ^= PIECE_LO[(old + 6) * 64 + cell];
      this.hi ^= PIECE_HI[(old + 6) * 64 + cell];
    }
    if (piece) {
      this.lo ^= PIECE_LO[(piece + 6) * 64 + cell];
      this.hi ^= PIECE_HI[(piece + 6) * 64 + cell];
      if (piece === KING) this.whiteKing = cell;
      else if (piece === -KING) this.blackKing = cell;
    }
  }
}
