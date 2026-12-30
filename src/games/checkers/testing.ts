import type { Piece, Side, State } from './rules';

export const cellOf = (sq: string) => (8 - Number(sq[1])) * 8 + 'abcdefgh'.indexOf(sq[0]);

/** A position from square names: pos('w', 'c3 Kd4', 'f6'). K marks a king. */
export function pos(turn: Side, white: string, black: string): State {
  const pieces: Piece[] = [];
  const add = (side: Side, list: string) => {
    for (const s of list.split(' ').filter(Boolean)) {
      pieces.push({ id: pieces.length, side, king: s[0] === 'K', cell: cellOf(s.replace('K', '')) });
    }
  };
  add('w', white);
  add('b', black);
  return { pieces, turn, quiet: 0, seen: [] };
}

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A clock that jumps at every look, so "hard" thinks briefly and always the same amount. */
export function fastClock() {
  let ms = 0;
  return () => (ms += 20);
}
