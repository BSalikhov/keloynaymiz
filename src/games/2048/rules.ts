// 2048. Cells are 0-15, row by row from the top.
import type { Rng } from '@/shared/rng';

export type Direction = 'up' | 'down' | 'left' | 'right';
export type Tile = { id: number; value: number; cell: number };
export type Position = { tiles: Tile[]; score: number };
export type State = Position & { nextId: number; won: boolean; prev: Position | null };

const GOAL = 2048;
const FOUR_FROM = 0.9; // 10% of new tiles are 4s

/** The four lines of a direction, each starting at the wall the tiles move towards. */
const LINES: Record<Direction, number[][]> = {
  left: [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((i) => r * 4 + i)),
  right: [0, 1, 2, 3].map((r) => [3, 2, 1, 0].map((i) => r * 4 + i)),
  up: [0, 1, 2, 3].map((c) => [0, 1, 2, 3].map((i) => i * 4 + c)),
  down: [0, 1, 2, 3].map((c) => [3, 2, 1, 0].map((i) => i * 4 + c)),
};

/** Moves every tile. `eaten` are the tiles merged away, placed where they ended up. */
export function slide(tiles: Tile[], dir: Direction): { tiles: Tile[]; eaten: Tile[]; gained: number; moved: boolean } {
  const at = new Map(tiles.map((t) => [t.cell, t]));
  const kept: Tile[] = [];
  const eaten: Tile[] = [];
  let gained = 0;
  let moved = false;
  for (const line of LINES[dir]) {
    let filled = 0;
    let open: Tile | null = null; // the last tile placed, if it may still merge
    for (const cell of line) {
      const tile = at.get(cell);
      if (!tile) continue;
      if (open && open.value === tile.value) {
        eaten.push({ ...tile, cell: open.cell });
        open.value *= 2;
        gained += open.value;
        open = null;
        moved = true;
      } else {
        open = { ...tile, cell: line[filled++] };
        kept.push(open);
        if (open.cell !== cell) moved = true;
      }
    }
  }
  return { tiles: kept, eaten, gained, moved };
}

function withNewTile(tiles: Tile[], id: number, rng: Rng): Tile[] {
  const used = new Set(tiles.map((t) => t.cell));
  const free = Array.from({ length: 16 }, (_, c) => c).filter((c) => !used.has(c));
  const cell = free[Math.floor(rng() * free.length)];
  return [...tiles, { id, value: rng() < FOUR_FROM ? 2 : 4, cell }];
}

export function newGame(rng: Rng): State {
  return { tiles: withNewTile(withNewTile([], 0, rng), 1, rng), score: 0, nextId: 2, won: false, prev: null };
}

/** Returns the same object when nothing can move that way. */
export function move(state: State, dir: Direction, rng: Rng): State {
  const { tiles, gained, moved } = slide(state.tiles, dir);
  if (!moved) return state;
  return {
    tiles: withNewTile(tiles, state.nextId, rng),
    score: state.score + gained,
    nextId: state.nextId + 1,
    won: state.won || tiles.some((t) => t.value >= GOAL),
    prev: { tiles: state.tiles, score: state.score },
  };
}

/** One step back. `won` stays, so the same win is never counted twice. */
export const undo = (state: State): State => (state.prev ? { ...state, ...state.prev, prev: null } : state);

export const isOver = (state: State): boolean =>
  state.tiles.length === 16 && !slide(state.tiles, 'left').moved && !slide(state.tiles, 'up').moved;

export function toBoard(position: Position): number[] {
  const board = new Array<number>(16).fill(0);
  for (const t of position.tiles) board[t.cell] = t.value;
  return board;
}

function isPosition(x: unknown, nextId: number): x is Position {
  const p = x as Position | null;
  if (typeof p !== 'object' || p === null || !Number.isInteger(p.score) || p.score < 0) return false;
  if (!Array.isArray(p.tiles) || p.tiles.length === 0) return false;
  const inRange = (n: number, end: number) => Number.isInteger(n) && n >= 0 && n < end;
  return (
    p.tiles.every(
      (t) => typeof t === 'object' && t !== null && inRange(t.id, nextId) && inRange(t.cell, 16) && t.value >= 2 && Number.isInteger(Math.log2(t.value)),
    ) &&
    new Set(p.tiles.map((t) => t.id)).size === p.tiles.length &&
    new Set(p.tiles.map((t) => t.cell)).size === p.tiles.length
  );
}

export function isState(x: unknown): x is State {
  const s = x as State | null;
  return (
    typeof s === 'object' &&
    s !== null &&
    Number.isInteger(s.nextId) &&
    typeof s.won === 'boolean' &&
    isPosition(s, s.nextId) &&
    (s.prev === null || isPosition(s.prev, s.nextId))
  );
}
