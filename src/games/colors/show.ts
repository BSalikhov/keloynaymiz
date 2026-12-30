// The fireworks after a level: what goes up, where and when. Each shell opens in the outline of a stone.

/** `at` is when it is launched, `x` and `y` where it opens, as shares of the board. */
export type Shell = { at: number; color: number; x: number; y: number; big: boolean };
type Point = [number, number];

export const RISE_MS = 460;
export const OPEN_MS = 1150;

const corners = (n: number, turn: number, stretch: Point = [1, 1]): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * 2 * Math.PI;
    return [Math.cos(a) * stretch[0], Math.sin(a) * stretch[1]];
  });
const UP = -Math.PI / 2;
const DROP: Point[] = corners(24, UP).map(([x, y], i) => (i === 0 ? [0, -1.2] : [x * 0.8, y * 0.8 + 0.16]));
/** By colour, as in GemView: circle, square, drop, triangle, diamond, hexagon. */
const SHAPES: Point[][] = [
  corners(72, UP),
  corners(4, Math.PI / 4, [1.25, 1.25]),
  DROP.filter((_, i) => ![1, 2, 22, 23].includes(i)),
  corners(3, UP, [1.2, 1.2]),
  corners(4, UP, [1, 1.25]),
  corners(6, 0, [1.1, 1.1]),
];

/** Points spread evenly along the outline of a stone. */
export function outlineOf(color: number, count: number): Point[] {
  const shape = SHAPES[color];
  const sides = shape.map((from, i) => {
    const to = shape[(i + 1) % shape.length];
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const around = sides.reduce((n, s) => n + s.length, 0);
  return Array.from({ length: count }, (_, i) => {
    let left = (i / count) * around;
    const side = sides.find((s) => (left < s.length ? true : ((left -= s.length), false))) ?? sides[0];
    const t = left / side.length;
    return [side.from[0] + (side.to[0] - side.from[0]) * t, side.from[1] + (side.to[1] - side.from[1]) * t];
  });
}

const shell = (at: number, color: number, x: number, y: number, big = false): Shell => ({ at, color, x, y, big });
const ONE = [shell(250, 2, 0.5, 0.4, true), shell(800, 0, 0.27, 0.52), shell(1100, 1, 0.73, 0.46)];
const TWO = [...ONE, shell(1700, 3, 0.33, 0.42, true), shell(2050, 4, 0.68, 0.4, true)];
/** Three stars end with all the stones at once. */
const THREE = [
  ...TWO,
  shell(2650, 5, 0.5, 0.36, true),
  shell(3150, 0, 0.24, 0.34),
  shell(3230, 1, 0.76, 0.34),
  shell(3310, 2, 0.5, 0.56, true),
  shell(3390, 3, 0.22, 0.66),
  shell(3470, 4, 0.78, 0.66),
];
export const showFor = (stars: number): Shell[] => [ONE, TWO, THREE][stars - 1] ?? [];
/** How long the sky stays dark, by the number of shells. */
export const SHOW_MS: Record<number, number> = Object.fromEntries(
  [ONE, TWO, THREE].map((show) => [show.length, show[show.length - 1].at + RISE_MS + OPEN_MS + 100]),
);
