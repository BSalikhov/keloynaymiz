// Turns a move into what is shown and heard, moment by moment.
import type { Cue } from '@/shared/feedback';

import type { Burst } from './Effects';
import { SIZE, swapped, type Gem, type Made, type State, type Step } from './rules';

export const FALL_MS = 340;
/** The part of a fall after which the gems touch down; the rest is the bounce. */
export const TOUCH = 0.66;
/** One moment of a move. */
export type Frame = {
  board: Gem[];
  clearing: number[];
  /** Power gems being made; the gems they are made from slide together. */
  made: Made[];
  /** The row above the board where each new gem starts. */
  enter: Record<number, number>;
  burst: Burst | null;
  /** Gems (by id) that shake their heads, or draw the eye. */
  wiggle: { key: number; ids: number[] } | null;
  ms: number;
};
export const SWAP_MS = 150;
const CLEAR_MS = 280;
const BLAST_MS = 460; // when a power gem goes off
const RIPPLE_MS = 45; // a blast reaches the next cell this much later
const SHUFFLE_MS = 600;
const DEAL_MS = 680;

/** `cues` sound at once; `lands` is heard when the gems reach the bottom. */
export type Shot = Frame & { score: number; cues: Cue[]; lands?: boolean; mixed?: boolean };
export const STILL = { clearing: [], made: [], enter: {}, burst: null, wiggle: null, cues: [] };
const RUNGS: Cue[] = ['chime1', 'chime2', 'chime3', 'chime4', 'chime5', 'chime6'];
const HEARD = { fire: ['fire'], bigFire: ['fire'], bolt: ['bolt'], star: ['bolt'], triple: ['fire', 'bolt'], prism: ['prism'] } as const;

/** Where each new gem starts: as far above the board as its column has new gems. */
function entries(board: Gem[], before: Gem[]): Record<number, number> {
  const known = new Set(before.map((g) => g.id));
  const enter: Record<number, number> = {};
  for (let col = 0; col < SIZE; col++) {
    const rows = Array.from({ length: SIZE }, (_, r) => r).filter((r) => !known.has(board[r * SIZE + col].id));
    for (const r of rows) enter[board[r * SIZE + col].id] = r - rows.length;
  }
  return enter;
}

let count = 0; // tells one burst or shake from the next

/** Where splinters fly, and when: a blast spreads from its middle. */
function burstOf(step: Step, board: Gem[], link: number): Burst {
  const united = new Set(step.made.flatMap((m) => m.from));
  const far = (a: number, b: number) =>
    Math.max(Math.abs((a % SIZE) - (b % SIZE)), Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)));
  const gems = step.cleared.map((id) => {
    const cell = board.findIndex((g) => g.id === id);
    const hits = step.blasts.filter((b) => b.cell === cell || b.reach.includes(cell)).map((b) => far(b.cell, cell));
    return { cell, id, color: board[cell].color, delay: hits.length ? Math.min(...hits) * RIPPLE_MS : 0 };
  });
  // Gems that unite do not shatter, unless nothing else is left to show where the points come from.
  const loose = gems.filter((g) => !united.has(g.id));
  return { key: ++count, gems: loose.length ? loose : gems, blasts: step.blasts, gained: step.gained, link };
}

/** What a clearing sounds like. Every link of a chain rings a step higher. */
const cuesFor = (step: Step, link: number): Cue[] => [
  RUNGS[Math.min(link, RUNGS.length) - 1],
  ...new Set(step.blasts.flatMap((b) => HEARD[b.kind])),
  ...(step.made.length ? (['forge'] as const) : []),
];

/** Everything to show for a move, in order. */
export function shotsFor(before: State, a: number, b: number, steps: Step[], after: State, shuffled: boolean): Shot[] {
  let board = swapped(before.board, a, b);
  let score = before.score;
  const shots: Shot[] = [{ ...STILL, board, score, ms: SWAP_MS, cues: ['move'] }];
  steps.forEach((step, i) => {
    const { cleared, made, blasts } = step;
    score += step.gained;
    const burst = burstOf(step, board, i + 1);
    shots.push({ ...STILL, board, clearing: cleared, made, burst, score, ms: blasts.length ? BLAST_MS : CLEAR_MS, cues: cuesFor(step, i + 1) });
    const before = [...board, ...made.map((m) => m.gem)];
    shots.push({ ...STILL, board: step.board, enter: entries(step.board, before), burst, score, ms: FALL_MS, lands: true });
    board = step.board;
  });
  if (shuffled) shots.push({ ...STILL, board: after.board, score, ms: SHUFFLE_MS, cues: ['deal'], mixed: true });
  return shots;
}

/** A nudge or a shake of the head for these gems. */
export const wiggleOf = (...ids: number[]) => ({ key: ++count, ids });

/** A swap that lines up nothing: there, back, and no. */
export function refused({ board, score }: State, a: number, b: number): Shot[] {
  return [
    { ...STILL, board: swapped(board, a, b), score, ms: SWAP_MS, cues: ['move'] },
    { ...STILL, board, score, ms: SWAP_MS, cues: ['refuse'], wiggle: wiggleOf(board[a].id, board[b].id) },
  ];
}

/** A new level: the gems pour in, some columns a little behind the others. */
export function dealt({ board, score }: State): Shot[] {
  const enter = Object.fromEntries(board.map((g, cell) => [g.id, Math.floor(cell / SIZE) - SIZE - 1 - (((cell % SIZE) * 3) % 5)]));
  return [{ ...STILL, board, score, enter, ms: DEAL_MS, cues: ['deal'], lands: true }];
}
