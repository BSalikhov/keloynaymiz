import type { Position } from './position';

/** What a piece is worth, by its number; the first is for an empty square. */
export const WORTH = [0, 100, 320, 330, 500, 950, 0];

// Good squares for each piece, seen from white; the first row is the far side.
const PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];
const KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];
const BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];
const ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];
const QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];
const KING_EARLY = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];
const KING_LATE = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];
const PLACE = [PAWN, PAWN, KNIGHT, BISHOP, ROOK, QUEEN].map((places) => Int16Array.from(places));

/** How much of the fight is still on the board: 24 at the start, 0 with only pawns. */
const WEIGHT = [0, 0, 1, 1, 2, 4, 0];
const FULL = 24;
/** A pawn that no enemy pawn can stop, by the rows it still has to go. */
const PASSED = [0, 120, 80, 50, 30, 15, 10, 0];

// By column, with one more at each side: the pawn nearest to the top and to the bottom, and how many.
const whiteLow = new Int8Array(10);
const blackHigh = new Int8Array(10);
const whitePawns = new Int8Array(10);
const blackPawns = new Int8Array(10);

const fromCentre = (cell: number) => {
  const [r, c] = [cell >> 3, cell & 7];
  return Math.max(3 - r, r - 4) + Math.max(3 - c, c - 4);
};
const apart = (a: number, b: number) => Math.abs((a >> 3) - (b >> 3)) + Math.abs((a & 7) - (b & 7));

/** How good a quiet position is, in hundredths of a pawn; positive is good for the side to move. */
export function evaluate(position: Position): number {
  const { cells, turn } = position;
  whiteLow.fill(-1);
  blackHigh.fill(8);
  whitePawns.fill(0);
  blackPawns.fill(0);
  let score = 0;
  let weight = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let white = 0; // what each side has besides its king
  let black = 0;

  for (let cell = 0; cell < 64; cell++) {
    const v = cells[cell];
    if (v === 0) continue;
    if (v > 0) {
      if (v === 6) continue;
      white += WORTH[v];
      score += PLACE[v][cell];
      weight += WEIGHT[v];
      if (v === 1) {
        const col = (cell & 7) + 1;
        whitePawns[col]++;
        whiteLow[col] = cell >> 3; // the last one found is the lowest
      } else if (v === 3) whiteBishops++;
    } else {
      if (v === -6) continue;
      black += WORTH[-v];
      score -= PLACE[-v][cell ^ 56];
      weight += WEIGHT[-v];
      if (v === -1) {
        const col = (cell & 7) + 1;
        blackPawns[col]++;
        if (blackHigh[col] === 8) blackHigh[col] = cell >> 3;
      } else if (v === -3) blackBishops++;
    }
  }
  score += white - black;
  if (whiteBishops > 1) score += 30;
  if (blackBishops > 1) score -= 30;

  for (let cell = 0; cell < 64; cell++) {
    const v = cells[cell];
    if (v === 0 || v === 6 || v === -6) continue;
    const col = (cell & 7) + 1;
    const row = cell >> 3;
    if (v === 1) {
      if (whitePawns[col] > 1) score -= 10;
      if (!whitePawns[col - 1] && !whitePawns[col + 1]) score -= 12;
      if (blackHigh[col] >= row && blackHigh[col - 1] >= row && blackHigh[col + 1] >= row) score += PASSED[row];
    } else if (v === -1) {
      if (blackPawns[col] > 1) score += 10;
      if (!blackPawns[col - 1] && !blackPawns[col + 1]) score += 12;
      if (whiteLow[col] <= row && whiteLow[col - 1] <= row && whiteLow[col + 1] <= row) score -= PASSED[7 - row];
    } else if (v === 4 && !whitePawns[col]) score += blackPawns[col] ? 8 : 18;
    else if (v === -4 && !blackPawns[col]) score -= whitePawns[col] ? 8 : 18;
  }

  const early = Math.min(weight, FULL) / FULL;
  const whiteKing = position.king(1);
  const blackKing = position.king(-1);
  score += early * (KING_EARLY[whiteKing] - KING_EARLY[blackKing ^ 56]) + (1 - early) * (KING_LATE[whiteKing] - KING_LATE[blackKing ^ 56]);
  if (early > 0.4) score += early * (shield(cells, whiteKing, 1) - shield(cells, blackKing, -1));

  // With a bare king against it, the stronger side drives that king to the edge and comes closer.
  if (black === 0 && white >= 500) score += 15 * fromCentre(blackKing) + 6 * (14 - apart(whiteKing, blackKing));
  if (white === 0 && black >= 500) score -= 15 * fromCentre(whiteKing) + 6 * (14 - apart(whiteKing, blackKing));

  return Math.round(score) * turn + 10; // it is good to be on the move
}

/** Own pawns right in front of the king. */
function shield(cells: Int8Array, king: number, side: number): number {
  const row = (king >> 3) - side;
  if (row < 0 || row > 7) return 0;
  let sum = 0;
  for (let col = Math.max(0, (king & 7) - 1); col <= Math.min(7, (king & 7) + 1); col++) {
    if (cells[row * 8 + col] === side) sum += 12;
    else if (row - side >= 0 && row - side < 8 && cells[(row - side) * 8 + col] === side) sum += 6;
  }
  return sum;
}
