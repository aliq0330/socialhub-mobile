import { cos, sin } from '../../../kit/physics/num.ts';

/**
 * The street the match is played on: a square between tall houses with cut corners, a goal as high as a house at each end. Everything is closed, so
 * neither the ball nor a player can leave it. Only + - * / and `sqrt` (`kit/physics/num.ts`): server and phone get the same numbers.
 */
export const X = 30;
export const Z = 72;
/** The corners are cut off where |x| + |z| reaches this. */
export const CUT = 90;
/** Nobody flies higher; the light net over the street. */
export const TOP = 42;
export const GOAL = { half: 13, high: 15, deep: 13 } as const;
export const BALL_R = 5;
export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
/** Two bridges over the street and the cube with the score: something to swing from in the middle. */
export const BARS: readonly Box[] = [
  { x0: -X, x1: X, y0: 21, y1: 23, z0: -31, z1: -29 },
  { x0: -X, x1: X, y0: 21, y1: 23, z0: 29, z1: 31 },
  { x0: -4, x1: 4, y0: 27, y1: 33, z0: -4, z1: 4 },
];
/** Glowing spheres that make the next shot burn. Two hang in the open, two stand on the bridges. */
export const ORBS: readonly (readonly [number, number, number])[] = [[-19, 15, 0], [19, 15, 0], [0, 24.6, -30], [0, 24.6, 30]];
export const CARS: readonly (readonly [number, number, number])[] = [
  [-26, -44, 0], [26, -36, 0.06], [-26, -12, -0.05], [26, -8, 3.14], [-26, 14, 3.2], [26, 12, 0], [-26, 40, 0.08], [26, 46, 3.1], [-21, 60, 0.9], [21, -60, 4.0],
];
const S = 0.7071067811865476;

export interface Spot { x: number; y: number; z: number }
export interface Moving extends Spot { vx: number; vy: number; vz: number }
/** What a round thing touched: the way out of it. */
export type Touch = (nx: number, ny: number, nz: number, what: 'floor' | 'wall' | 'post' | 'roof' | 'bar') => void;

/** Pushes a ball of radius `r` out of everything solid and tells what it touched. */
export function keep(o: Spot, r: number, touch: Touch): void {
  if (o.y < r) { o.y = r; touch(0, 1, 0, 'floor'); }
  if (o.y > TOP - r) { o.y = TOP - r; touch(0, -1, 0, 'roof'); }
  const sx = o.x < 0 ? -1 : 1;
  const sz = o.z < 0 ? -1 : 1;
  let ax = o.x * sx;
  let az = o.z * sz;
  if (az > Z) {
    // straight through the end of the street beside the goal: back in front of it
    const out = Math.max(ax - GOAL.half, o.y - GOAL.high);
    if (out > 0 && az - Z < out + 1) { az = Z - r; o.z = az * sz; touch(0, 0, -sz, 'wall'); }
  }
  if (az <= Z) {
    if (ax > X - r) { ax = X - r; o.x = ax * sx; touch(-sx, 0, 0, 'wall'); }
    const over = (ax + az - CUT) * S + r;
    if (over > 0) { ax -= over * S; az -= over * S; o.x = ax * sx; o.z = az * sz; touch(-sx * S, 0, -sz * S, 'wall'); }
    if (az > Z - r) {
      if (ax < GOAL.half && o.y < GOAL.high) {
        // in front of the open goal: only its frame can be touched
        for (const [dx, dy] of [[ax - GOAL.half, 0], [0, o.y - GOAL.high]] as const) {
          const dz = az - Z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d >= r || d < 1e-6) continue;
          const [nx, ny, nz] = [dx / d, dy / d, dz / d];
          ax += nx * (r - d); az += nz * (r - d); o.y += ny * (r - d);
          o.x = ax * sx; o.z = az * sz;
          touch(nx * sx, ny, nz * sz, 'post');
        }
      } else { az = Z - r; o.z = az * sz; touch(0, 0, -sz, 'wall'); }
    }
  } else {
    // inside the goal
    if (ax > GOAL.half - r) { ax = GOAL.half - r; o.x = ax * sx; touch(-sx, 0, 0, 'wall'); }
    if (o.y > GOAL.high - r) { o.y = GOAL.high - r; touch(0, -1, 0, 'bar'); }
    if (az > Z + GOAL.deep - r) { az = Z + GOAL.deep - r; o.z = az * sz; touch(0, 0, -sz, 'wall'); }
  }
  for (const b of BARS) {
    const dx = o.x - (o.x < b.x0 ? b.x0 : o.x > b.x1 ? b.x1 : o.x);
    const dy = o.y - (o.y < b.y0 ? b.y0 : o.y > b.y1 ? b.y1 : o.y);
    const dz = o.z - (o.z < b.z0 ? b.z0 : o.z > b.z1 ? b.z1 : o.z);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= r) continue;
    if (d > 1e-6) { o.x += (dx / d) * (r - d); o.y += (dy / d) * (r - d); o.z += (dz / d) * (r - d); touch(dx / d, dy / d, dz / d, 'bar'); }
    else {
      // the middle is inside: out through the nearest face
      const [up, dn, f, k] = [b.y1 - o.y, o.y - b.y0, b.z1 - o.z, o.z - b.z0];
      const m = Math.min(up, dn, f, k);
      if (m === up) { o.y = b.y1 + r; touch(0, 1, 0, 'bar'); } else if (m === dn) { o.y = b.y0 - r; touch(0, -1, 0, 'bar'); } else if (m === f) { o.z = b.z1 + r; touch(0, 0, 1, 'bar'); } else { o.z = b.z0 - r; touch(0, 0, -1, 'bar'); }
    }
  }
}

/** Where a line from `o` in direction `d` (length 1) meets a house, a bridge or the cube; null = only air, the street or the net. */
export function aim(o: Spot, dx: number, dy: number, dz: number, most: number): { x: number; y: number; z: number; t: number } | null {
  let t = most;
  let hit = false;
  const near = (v: number, solid = true): void => { if (v > 0.05 && v < t) { t = v; hit = solid; } };
  if (dy < 0) near(-o.y / dy, false);
  if (dy > 0) near((TOP - o.y) / dy, false);
  if (Math.abs(o.z) <= Z) {
    if (dx !== 0) near(((dx > 0 ? X : -X) - o.x) / dx);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const v = dx * a + dz * b; if (v > 0) near((CUT - o.x * a - o.z * b) / v); }
    if (dz !== 0) {
      const e = ((dz > 0 ? Z : -Z) - o.z) / dz;
      if (e < t) {
        // through the open goal to its back wall
        if (Math.abs(o.x + dx * e) < GOAL.half && o.y + dy * e < GOAL.high) near(((dz > 0 ? Z + GOAL.deep : -Z - GOAL.deep) - o.z) / dz); else near(e);
      }
    }
  } else {
    if (dx !== 0) near(((dx > 0 ? GOAL.half : -GOAL.half) - o.x) / dx);
    if (dy > 0) near((GOAL.high - o.y) / dy);
  }
  for (const b of BARS) {
    let lo = 0;
    let hi = t;
    for (const [p, v, a, c] of [[o.x, dx, b.x0, b.x1], [o.y, dy, b.y0, b.y1], [o.z, dz, b.z0, b.z1]] as const) {
      if (Math.abs(v) < 1e-9) { if (p < a || p > c) { lo = 1; hi = 0; } continue; }
      const [q, w] = [(a - p) / v, (c - p) / v];
      lo = Math.max(lo, Math.min(q, w));
      hi = Math.min(hi, Math.max(q, w));
    }
    if (lo < hi && lo > 0.05) { t = lo; hit = true; }
  }
  return hit ? { x: o.x + dx * t, y: o.y + dy * t, z: o.z + dz * t, t } : null;
}

const FAN = [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15].map((a) => [cos(a), sin(a)] as const);
const RISE = [0.62, 0.9, 0.38, 1.15].map((a) => [cos(a), sin(a)] as const);
/** The best place for a hook when somebody wants to fly towards (sx, sz): high, ahead, not too close. */
export function anchor(o: Spot, sx: number, sz: number, most: number = REACH.swing): { x: number; y: number; z: number } | null {
  let best: { x: number; y: number; z: number } | null = null;
  let top = 0;
  for (const [c, s] of FAN) {
    const [fx, fz] = [sx * c + sz * s, sz * c - sx * s];
    for (const [flat, up] of RISE) {
      const h = aim(o, fx * flat, up, fz * flat, most);
      if (!h || h.y < o.y + 5 || h.t < 7) continue;
      const ahead = ((h.x - o.x) * sx + (h.z - o.z) * sz) / h.t;
      const good = 1 + ahead * 1.5 + Math.min(1, (h.y - o.y) / 16) * 0.7 - Math.abs(h.t - 24) * 0.014;
      if (good > top) { top = good; best = h; }
    }
  }
  return best;
}
/** The longest hook there is; each kind has its own reach (`places.ts`). */
export const REACH = { swing: 68, ball: 56 } as const;
