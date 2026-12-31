import type { Rng } from '@/shared/rng';

import type { Level } from '../duel/mode';
import { bookMoves } from './book';
import { evaluate, WORTH } from './evaluate';
import { fromOf, Position, promotedTo, QUEEN, toOf } from './position';
import { applyMove, legalMoves, packed, result, toPosition, type Move, type State } from './rules';

const HARD_MS = 1000;
/** The screen gets its turn after this long. */
export const SLICE_MS = 10;
const NODES_PER_LOOK = 200; // how often the clock is read
/**
 * The weaker levels look `depth` moves past their own and judge with a blur, in hundredths of a pawn: they do not see
 * smaller differences. Now and then they are careless: no look ahead but for
 * captures, and a wider blur, which can cost a pawn or a piece but not a queen.
 */
const WEAKER = {
  easy: { depth: 0, blur: 70, careless: 0.15, carelessBlur: 300 },
  medium: { depth: 1, blur: 50, careless: 0.4, carelessBlur: 150 },
};

const INFINITE = 32_000;
const WIN = 30_000;
const SURE = WIN - 1000; // scores beyond this are a checkmate in sight
const DEEPEST = 60;

class OutOfTime extends Error {}

// What was found out about positions, so that nothing is thought through twice.
const SLOTS = 1 << 17;
const [EXACT, AT_LEAST, AT_MOST] = [0, 1, 2];
let memory: { keys: Int32Array; facts: Int32Array; scores: Int16Array } | undefined;

type Thinking = Generator<void, number>;

class Thinker {
  private readonly keys: Int32Array;
  private readonly facts: Int32Array; // move, depth and kind of score
  private readonly scores: Int16Array;
  private readonly habits = new Int32Array(13 * 64); // quiet moves that were good elsewhere
  private readonly killers = new Int32Array((DEEPEST + 40) * 2);
  private readonly met = new Set<number>(); // positions of this game and on the way to the present thought
  private nodes = 0;
  private looked = 0;
  private sliceEnd: number;
  /** When it has to stop, whatever it is thinking of. */
  deadline = Infinity;

  constructor(
    readonly position: Position,
    seen: string[],
    private readonly now: () => number,
  ) {
    memory ??= { keys: new Int32Array(SLOTS), facts: new Int32Array(SLOTS), scores: new Int16Array(SLOTS) };
    memory.facts.fill(0);
    ({ keys: this.keys, facts: this.facts, scores: this.scores } = memory);
    for (const fen of seen) this.met.add(new Position(fen).key());
    this.sliceEnd = now() + SLICE_MS;
  }

  /** Puts the moves worth looking at first in front: the score is packed above the move itself. */
  private rank(moves: number[], first: number, ply: number): number[] {
    const { cells } = this.position;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const taken = Math.abs(cells[toOf(m)]);
      const promoted = promotedTo(m);
      let score: number;
      if (m === first) score = 4_000_000;
      else if (taken || promoted === QUEEN) score = 2_000_000 + 16 * WORTH[taken] + 8 * WORTH[promoted] - WORTH[Math.abs(cells[fromOf(m)])];
      else if (m === this.killers[ply * 2]) score = 1_500_001;
      else if (m === this.killers[ply * 2 + 1]) score = 1_500_000;
      else score = this.habits[(cells[fromOf(m)] + 6) * 64 + toOf(m)];
      moves[i] = score * 32768 + m;
    }
    return moves;
  }

  /** The best of the moves from `i` on is moved to `i`. */
  private pick(ranked: number[], i: number): number {
    let best = i;
    for (let j = i + 1; j < ranked.length; j++) if (ranked[j] > ranked[best]) best = j;
    const value = ranked[best];
    ranked[best] = ranked[i];
    ranked[i] = value;
    return value % 32768;
  }

  /** Follows only captures, until the position is quiet enough to be judged. */
  private settle(alpha: number, beta: number, ply: number): number {
    const { position } = this;
    this.nodes++;
    const checked = position.inCheck();
    if (!checked || ply > DEEPEST) {
      const still = evaluate(position);
      if (still >= beta) return still;
      if (still > alpha) alpha = still;
      if (still + WORTH[QUEEN] + 200 < alpha || ply > DEEPEST) return alpha;
    }
    const ranked = this.rank(position.moves(!checked), 0, ply);
    let any = false;
    for (let i = 0; i < ranked.length; i++) {
      if (!position.play(this.pick(ranked, i))) continue;
      any = true;
      const score = -this.settle(-beta, -alpha, ply + 1);
      position.back();
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return checked && !any ? ply - WIN : alpha;
  }

  /** Lets the screen breathe, and stops when the time is up. */
  private *look(): Generator<void, void> {
    this.looked = this.nodes;
    const time = this.now();
    if (time > this.deadline) throw new OutOfTime();
    if (time < this.sliceEnd) return;
    yield;
    this.sliceEnd = this.now() + SLICE_MS;
  }

  /** The score for the side to move, looking `depth` moves ahead. */
  *search(depth: number, alpha: number, beta: number, ply: number, mayPass = true): Thinking {
    const { position, met } = this;
    const key = position.key();
    if (met.has(key)) return 0;
    const checked = position.inCheck();
    if (checked) depth++;
    if (depth <= 0 || ply >= DEEPEST) return this.settle(alpha, beta, ply);
    this.nodes++;
    if (this.nodes - this.looked >= NODES_PER_LOOK) yield* this.look();

    const slot = position.lo & (SLOTS - 1);
    const fact = this.keys[slot] === position.hi ? this.facts[slot] : 0;
    if (fact && ((fact >> 15) & 127) >= depth) {
      let score = this.scores[slot];
      if (score > SURE) score -= ply;
      else if (score < -SURE) score += ply;
      const kind = fact >> 22;
      if (kind === EXACT || (kind === AT_LEAST && score >= beta) || (kind === AT_MOST && score <= alpha)) return score;
    }

    // If even doing nothing is good enough, a real move will be too. Not so with only pawns left.
    const narrow = beta - alpha === 1;
    if (mayPass && narrow && !checked && depth >= 3 && beta < SURE && this.hasPieces() && evaluate(position) >= beta) {
      position.pass();
      const score = -(yield* this.search(depth - 3, -beta, -beta + 1, ply + 1, false));
      position.unpass();
      if (score >= beta) return score > SURE ? beta : score;
    }

    met.add(key);
    const ranked = this.rank(position.moves(), fact & 32767, ply);
    const { cells } = position;
    const before = alpha;
    let best = -INFINITE;
    let bestMove = 0;
    let tried = 0;
    for (let i = 0; i < ranked.length; i++) {
      const m = this.pick(ranked, i);
      const quiet = cells[toOf(m)] === 0 && promotedTo(m) === 0;
      if (!position.play(m)) continue;
      tried++;
      let score: number;
      if (tried === 1) score = -(yield* this.search(depth - 1, -beta, -alpha, ply + 1));
      else {
        // Later moves are rarely better: a quick look first, a real one only if it surprises.
        const less = quiet && !checked && depth >= 3 && tried > 4 ? (tried > 12 ? 2 : 1) : 0;
        score = -(yield* this.search(depth - 1 - less, -alpha - 1, -alpha, ply + 1));
        if (score > alpha && less) score = -(yield* this.search(depth - 1, -alpha - 1, -alpha, ply + 1));
        if (score > alpha && score < beta) score = -(yield* this.search(depth - 1, -beta, -alpha, ply + 1));
      }
      position.back();
      if (score > best) {
        best = score;
        bestMove = m;
      }
      if (score > alpha) alpha = score;
      if (alpha < beta) continue;
      if (quiet) this.remember(m, depth, ply);
      break;
    }
    met.delete(key);
    if (tried === 0) return checked ? ply - WIN : 0;

    this.keys[slot] = position.hi;
    this.scores[slot] = best > SURE ? best + ply : best < -SURE ? best - ply : best;
    this.facts[slot] = bestMove | (Math.min(depth, 127) << 15) | ((best >= beta ? AT_LEAST : best > before ? EXACT : AT_MOST) << 22);
    return best;
  }

  private remember(m: number, depth: number, ply: number) {
    const { killers, habits } = this;
    if (killers[ply * 2] !== m) {
      killers[ply * 2 + 1] = killers[ply * 2];
      killers[ply * 2] = m;
    }
    const at = (this.position.cells[fromOf(m)] + 6) * 64 + toOf(m);
    habits[at] = Math.min(habits[at] + depth * depth, 1_000_000);
  }

  private hasPieces(): boolean {
    const { cells, turn } = this.position;
    for (let cell = 0; cell < 64; cell++) {
      const v = cells[cell] * turn;
      if (v > 1 && v < 6) return true;
    }
    return false;
  }
}

/** Unlike the time of day, it never jumps. */
const clock = () => performance.now();

/** Chooses a move; between the stretches of its thinking, others may do something. */
export function* think(state: State, level: Level, rng: Rng, now: () => number = clock): Generator<void, Move> {
  const any = (list: Move[]) => list[Math.floor(rng() * list.length)];
  const moves = legalMoves(state);
  if (moves.length === 1) return moves[0];
  if (level !== 'easy') {
    const known = bookMoves(state);
    if (known.length) return any(known);
  }

  const thinker = new Thinker(toPosition(state), state.seen, now);
  const { position } = thinker;
  // Rules such as the third repetition are looked up for the move at hand; further ahead a repetition is a draw at once.
  const options = moves.map((move) => ({ move, m: packed(move), score: 0, draw: result(applyMove(state, move)) === 'draw' }));

  if (level !== 'hard') {
    const usual = WEAKER[level];
    const careless = rng() < usual.careless;
    const blur = careless ? usual.carelessBlur : usual.blur;
    const depth = careless ? 0 : usual.depth;
    for (const o of options) {
      position.play(o.m);
      o.score = o.draw ? 0 : -(yield* thinker.search(depth, -INFINITE, INFINITE, 1));
      position.back();
      if (Math.abs(o.score) < SURE) o.score += (rng() * 2 - 1) * blur;
    }
    return options.reduce((a, b) => (b.score > a.score ? b : a)).move;
  }

  const start = now();
  let best = options[0];
  try {
    for (let depth = 1; depth < DEEPEST; depth++) {
      if (depth === 3) thinker.deadline = start + HARD_MS; // two moves ahead it always looks, also on a slow phone
      let alpha = -INFINITE;
      for (const o of [...options]) {
        position.play(o.m);
        let score = 0;
        if (!o.draw) {
          score = alpha === -INFINITE ? alpha : -(yield* thinker.search(depth - 1, -alpha - 1, -alpha, 1));
          if (alpha === -INFINITE || score > alpha) score = -(yield* thinker.search(depth - 1, -INFINITE, -alpha, 1));
        }
        position.back();
        if (score <= alpha) continue;
        alpha = score;
        best = o;
        // The next round begins with it.
        options.splice(options.indexOf(o), 1);
        options.unshift(o);
      }
      // Another round takes several times as long as the last one.
      if (Math.abs(alpha) > SURE || now() - start > HARD_MS / 2) break;
    }
  } catch (e) {
    if (!(e instanceof OutOfTime)) throw e;
  }
  return best.move;
}

/** The same without a pause, for tests. */
export function chooseMove(state: State, level: Level, rng: Rng, now?: () => number): Move {
  const thoughts = think(state, level, rng, now);
  for (;;) {
    const { done, value } = thoughts.next();
    if (done) return value;
  }
}
