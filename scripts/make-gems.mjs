// Draws assets/gems/*.png: light traced through cut stones, with a soft shadow. Run: node scripts/make-gems.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 168; // three times the largest cell
const FINE = 4; // rays across a pixel
const BOUNCES = 6;
const GLASS = 1.75; // how strongly the stone bends light

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => add([0, 0, 0], a, 1 / Math.hypot(...a));
const mix = (a, b, t) => a + (b - a) * t;
const step = (low, high, x) => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** A room with a big soft lamp up on the left, a narrow one on the right and a pale floor. */
function room(d) {
  const key = step(0.8, 0.93, dot(d, unit([-0.5, 0.62, 0.62])));
  const side = step(0.93, 0.98, dot(d, unit([0.85, 0.1, 0.45])));
  const back = step(0.75, 0.95, dot(d, unit([0.25, -0.5, -0.8])));
  return 0.16 + 0.34 * step(-0.7, 1, d[1]) + 2.9 * key + 1.5 * side + 1.1 * back;
}

const turn = (deg) => (deg * Math.PI) / 180;
/** Corners of an even shape: how many, how big, and turned by how much. */
const even = (n, r, deg) => Array.from({ length: n }, (_, i) => [r * Math.cos(turn(deg + (i * 360) / n)), r * Math.sin(turn(deg + (i * 360) / n))]);
/** Cuts the corners off. */
const blunt = (points, k) =>
  points.flatMap((p, i) => {
    const [before, after] = [points.at(i - 1), points[(i + 1) % points.length]];
    return [before, after].map((q) => [mix(p[0], q[0], k), mix(p[1], q[1], k)]);
  });
/** A drop with its point up. */
const drop = Array.from({ length: 16 }, (_, i) => {
  const a = turn(90 + (i * 360) / 16);
  const r = i === 0 ? 0.93 : 0.66;
  return [r * Math.cos(a) * 1.14, r * Math.sin(a) * 1.08 - 0.17];
}).filter((_, i) => i !== 1 && i !== 15);

/** The flat faces of a stone cut to this outline: [direction, distance from the middle]. */
function cut(outline, { crown = 40, top = 0.3, deep = 48 } = {}) {
  const planes = [[[0, 0, 1], top]];
  const face = (n, d, slope, girdle, inset = 1) => {
    const [s, c] = [Math.sin(turn(slope)), Math.cos(turn(slope))];
    planes.push([[n[0] * s, n[1] * s, girdle < 0 ? -c : c], d * inset * s + Math.abs(girdle) * c]);
  };
  const sides = outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const n = unit([q[1] - p[1], p[0] - q[0], 0]);
    return { n, d: dot(n, [...p, 0]), p };
  });
  for (const { n, d, p } of sides) {
    planes.push([n, d]);
    face(n, d, crown + 14, 0.06);
    face(n, d, deep, -0.06);
    // Smaller faces on the corners.
    const r = Math.hypot(...p);
    const out = [p[0] / r, p[1] / r, 0];
    face(out, r, crown - 6, 0.08, 0.93);
    face(out, r, deep - 8, -0.06, 0.95);
  }
  return planes;
}

/** Where a ray enters or leaves the stone. */
function meet(planes, from, d, inside) {
  let [near, far, a, b] = [-Infinity, Infinity, null, null];
  for (const plane of planes) {
    const speed = dot(plane[0], d);
    const gap = plane[1] - dot(plane[0], from);
    if (Math.abs(speed) < 1e-9) {
      if (gap < 0) return null;
    } else if (speed < 0) {
      if (gap / speed > near) [near, a] = [gap / speed, plane];
    } else if (gap / speed < far) [far, b] = [gap / speed, plane];
  }
  if (near > far) return null;
  return inside ? { t: far, plane: b } : { t: near, plane: a };
}

/** The faces' own direction, rounded a little along the edges as on a polished stone. */
function smooth(planes, at, plane) {
  let n = plane[0];
  for (const other of planes) {
    if (other === plane) continue;
    const gap = other[1] - dot(other[0], at);
    if (gap < 0.03) n = add(n, other[0], 0.85 * (1 - gap / 0.03));
  }
  return unit(n);
}

function stone(planes, tint, x, y) {
  const hit = meet(planes, [x, y, 3], [0, 0, -1], false);
  if (!hit) return null;
  const at = [x, y, 3 - hit.t];
  const n = smooth(planes, at, hit.plane);
  const facing = n[2];
  const bounce = add([0, 0, -1], n, 2 * facing);
  const shine = 0.07 + 0.93 * (1 - facing) ** 5;
  // Into the stone.
  const k = 1 / GLASS;
  let d = unit(add([0, 0, -k], n, k * facing - Math.sqrt(1 - k * k * (1 - facing * facing))));
  let p = at;
  let path = 0;
  let glow = 0;
  let left = 1;
  for (let i = 0; i < BOUNCES && left > 0.02; i++) {
    const wall = meet(planes, p, d, true);
    if (!wall) break;
    path += wall.t;
    p = add(p, d, wall.t);
    const m = wall.plane[0];
    const c = dot(d, m);
    const out = 1 - GLASS * GLASS * (1 - c * c);
    if (out > 0) {
      const leaves = unit(add(add([0, 0, 0], d, GLASS), m, Math.sqrt(out) - GLASS * c));
      const stays = 0.08 + 0.92 * (1 - Math.sqrt(out)) ** 5;
      glow += left * (1 - stays) * room(leaves) * Math.exp(-0.16 * path);
      left *= stays;
    }
    d = add(d, m, -2 * c);
  }
  const light = 0.3 + 0.95 * glow + 0.5 * Math.max(0, dot(n, unit([-0.45, 0.6, 0.65])));
  const mirror = shine * room(bounce) * 1.35;
  return tint(light, [x, y], n).map((v) => v + mirror);
}

/** Dark, full and pale versions of one colour, by how much light there is. */
const dye = (deep, full, pale) => (light) =>
  full.map((_, i) => {
    const t = light / 1.05;
    return (t < 1 ? mix(deep[i], full[i], step(0.12, 1, t)) : mix(full[i], pale[i], Math.min(1, (t - 1) * 0.6))) / 255;
  });
/** Every colour at once, turning with the face the light meets. */
const rainbow = (light, [x, y], n) => {
  const hue = Math.atan2(y + n[1] * 0.6, x + n[0] * 0.6) + n[2] * 2;
  return [0, 2.1, 4.2].map((shift) => (0.62 + 0.42 * Math.cos(hue - shift)) * (0.45 + 0.6 * light));
};

const STONES = {
  0: [cut(even(12, 0.86, 15), { crown: 36 }), dye([96, 0, 18], [238, 24, 52], [255, 170, 170])],
  1: [cut(blunt(even(4, 1.09, 45), 0.13), { crown: 36 }), dye([0, 26, 110], [28, 118, 255], [170, 218, 255])],
  2: [cut(drop, { crown: 36 }), dye([146, 62, 0], [255, 184, 10], [255, 240, 150])],
  3: [cut(blunt(even(3, 1.12, 90).map(([x, y]) => [x, y - 0.17]), 0.12), { crown: 34, top: 0.27 }), dye([0, 66, 22], [30, 186, 66], [180, 255, 160])],
  4: [cut(blunt(even(4, 1, 90).map(([x, y]) => [x * 0.92, y]), 0.08), { crown: 36 }), dye([48, 0, 104], [156, 62, 246], [226, 184, 255])],
  5: [cut(even(6, 0.9, 0), { crown: 36 }), dye([104, 122, 146], [222, 232, 240], [255, 255, 255])],
  prism: [cut(even(10, 0.86, 18), { crown: 44, top: 0.42 }), rainbow],
};

const FLAME = [[0, 0.78], [0.2, 0.42], [0.44, 0.12], [0.46, -0.22], [0.26, -0.52], [0, -0.6], [-0.28, -0.52], [-0.47, -0.2], [-0.4, 0.14], [-0.22, 0.02], [-0.16, 0.42]];
const BOLT = [[0.16, 0.76], [-0.4, -0.08], [-0.06, -0.08], [-0.18, -0.74], [0.42, 0.18], [0.08, 0.18], [0.36, 0.76]];
/** How far a point is from the edge of a shape; below zero inside. */
function edge(points, x, y) {
  let best = Infinity;
  let inside = false;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    const [ex, ey, px, py] = [bx - ax, by - ay, x - ax, y - ay];
    const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey)));
    best = Math.min(best, Math.hypot(px - ex * t, py - ey * t));
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
  });
  return inside ? -best : best;
}
/** A glowing sign that is laid over a stone: white-hot inside, coloured at the rim, with a dark line to stand out. */
function sign(points, hot, rim, dark) {
  return (x, y) => {
    const d = edge(points, x * 1.25, y * 1.25) - 0.04;
    const body = step(0.015, -0.015, d);
    const line = step(0.12, 0.06, d);
    const heat = step(0, -0.17, d);
    const colour = hot.map((v, i) => mix(dark[i], mix(rim[i], v, heat), body) / 255);
    return [...colour, Math.max(line * 0.9, body)];
  };
}

const pictures = {
  ...Object.fromEntries(
    Object.entries(STONES).map(([name, [planes, tint]]) => [
      name,
      (x, y) => {
        const seen = stone(planes, tint, x * 1.1, y * 1.1 - 0.05);
        if (seen) return [...seen, 1];
        // A soft shadow a little lower down: the share of points nearby that the stone covers.
        let cover = 0;
        for (let i = 0; i < 12; i++) {
          const [a, r] = [i * 2.4, 0.16 * Math.sqrt((i + 0.5) / 12)];
          if (meet(planes, [x * 1.1 + r * Math.cos(a), y * 1.1 + 0.06 + r * Math.sin(a), 3], [0, 0, -1], false)) cover++;
        }
        return [0, 0.03, 0.04, (0.55 * cover) / 12];
      },
    ]),
  ),
  fire: sign(FLAME, [255, 252, 200], [255, 120, 0], [90, 14, 0]),
  bolt: sign(BOLT, [255, 255, 255], [90, 225, 255], [0, 30, 80]),
};

function png(paint) {
  const rows = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const sum = [0, 0, 0, 0];
      for (let k = 0; k < FINE * FINE; k++) {
        const at = (n, sub) => ((n + (sub + 0.5) / FINE) / SIZE) * 2 - 1;
        const [r, g, b, a] = paint(at(i, k % FINE), -at(j, Math.floor(k / FINE)));
        [r, g, b].forEach((v, c) => (sum[c] += Math.min(1, Math.max(0, v)) * a));
        sum[3] += a;
      }
      const o = j * (SIZE * 4 + 1) + 1 + i * 4;
      for (let c = 0; c < 3; c++) rows[o + c] = sum[3] ? Math.round((255 * sum[c]) / sum[3]) : 0;
      rows[o + 3] = Math.round((255 * sum[3]) / (FINE * FINE));
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SIZE, 0);
  head.writeUInt32BE(SIZE, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, paint] of Object.entries(pictures)) writeFileSync(new URL(`../assets/gems/${name}.png`, import.meta.url), png(paint));
