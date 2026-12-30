export type Level = { moves: number; target: number };

/** Two and three stars, as multiples of the target. */
export const STAR_STEPS = [1, 1.3, 1.6];

const MOVES = [20, 22, 18, 24, 20, 16];
// A person scores about 65 points a move: see levels.test.ts, which plays every level.
const EASIEST = 36; // points a move needed on level 1
const HARDEST = 66; // and on level 30

export const LEVELS: Level[] = Array.from({ length: 30 }, (_, i) => {
  const moves = MOVES[i % MOVES.length];
  const perMove = EASIEST + ((HARDEST - EASIEST) * i) / 29;
  return { moves, target: Math.round((moves * perMove) / 50) * 50 };
});
