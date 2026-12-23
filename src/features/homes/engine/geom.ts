import type { Pt } from './types.ts';

/** Small plane geometry on (x, z). A polygon runs anticlockwise when x is right and z is up on paper (positive area). */
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export const dist = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(bx - ax, bz - az);
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const round = (v: number, step: number): number => Math.round(v / step) * step;
/** Millimetres are enough for a house and keep the JSON short. */
export const mm = (v: number): number => Math.round(v * 1000) / 1000;

export function areaOf(p: readonly Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, z0] = p[i]!;
    const [x1, z1] = p[(i + 1) % p.length]!;
    a += x0 * z1 - x1 * z0;
  }
  return a / 2;
}

export function inside(p: readonly Pt[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i]!;
    const [xj, zj] = p[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

export function boundsOf(p: Iterable<Pt>): Rect {
  const r = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const [x, z] of p) {
    r.x0 = Math.min(r.x0, x);
    r.x1 = Math.max(r.x1, x);
    r.z0 = Math.min(r.z0, z);
    r.z1 = Math.max(r.z1, z);
  }
  return r;
}

/** Nearest point of a segment: how far along (metres from a), how far away, and on which side (positive = left on paper). */
export function onSegment(ax: number, az: number, bx: number, bz: number, x: number, z: number): { at: number; d: number; side: number; x: number; z: number } {
  const L = dist(ax, az, bx, bz) || 1e-9;
  const dx = (bx - ax) / L;
  const dz = (bz - az) / L;
  const at = clamp((x - ax) * dx + (z - az) * dz, 0, L);
  const px = ax + dx * at;
  const pz = az + dz * at;
  return { at, d: Math.hypot(x - px, z - pz), side: Math.sign(dx * (z - az) - dz * (x - ax)) || 1, x: px, z: pz };
}

/** Where two lines (point, direction) meet, or null when they run side by side. */
export function meet(ax: number, az: number, dx: number, dz: number, bx: number, bz: number, ex: number, ez: number): Pt | null {
  const k = dx * ez - dz * ex;
  if (Math.abs(k) < 1e-6) return null;
  const t = ((bx - ax) * ez - (bz - az) * ex) / k;
  return [ax + dx * t, az + dz * t];
}

export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Corners of a turned box (degrees, anticlockwise seen from above), in the order front left, front right, back right, back left. */
export function boxCorners(x: number, z: number, x0: number, z0: number, x1: number, z1: number, deg: number): Pt[] {
  return [[x0, z1] as Pt, [x1, z1] as Pt, [x1, z0] as Pt, [x0, z0] as Pt].map((p) => {
    const q = turn(p[0], p[1], deg);
    return [x + q[0], z + q[1]] as Pt;
  });
}

/** Turns (x, z) like an object with rotation.y = deg does. */
export function turn(x: number, z: number, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c + z * s, -x * s + z * c];
}

/** Do two convex outlines overlap by more than `slack`? (separating axes) */
export function overlap(a: readonly Pt[], b: readonly Pt[], slack = 0.01): boolean {
  for (const [p, q] of [[a, b], [b, a]] as const) {
    for (let i = 0; i < p.length; i++) {
      const [x0, z0] = p[i]!;
      const [x1, z1] = p[(i + 1) % p.length]!;
      const L = Math.hypot(x1 - x0, z1 - z0) || 1;
      const nx = (z1 - z0) / L;
      const nz = -(x1 - x0) / L;
      const span = (o: readonly Pt[]) => o.reduce<[number, number]>(([lo, hi], [x, z]) => [Math.min(lo, x * nx + z * nz), Math.max(hi, x * nx + z * nz)], [Infinity, -Infinity]);
      const [a0, a1] = span(p);
      const [b0, b1] = span(q);
      if (a1 - slack <= b0 || b1 - slack <= a0) return false;
    }
  }
  return true;
}

/** Moves every edge of an outline outwards by `o` (inwards when negative). */
export function grow(p: readonly Pt[], o: number): Pt[] {
  const n = p.length;
  const s = areaOf(p) > 0 ? 1 : -1;
  const line = (i: number) => {
    const [ax, az] = p[i]!;
    const [bx, bz] = p[(i + 1) % n]!;
    const L = Math.hypot(bx - ax, bz - az) || 1;
    const dx = (bx - ax) / L;
    const dz = (bz - az) / L;
    return [ax + dz * o * s, az - dx * o * s, dx, dz] as const;
  };
  return p.map((_, i) => {
    const a = line(mod(i - 1, n));
    const b = line(i);
    return meet(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]) ?? ([b[0], b[1]] as Pt);
  });
}

/** Leaves out points that lie on the line between their neighbours, and doubles. */
export function simplify(p: readonly Pt[], eps = 1e-4): Pt[] {
  let q = p.filter((a, i) => {
    const b = p[(i + 1) % p.length]!;
    return Math.abs(a[0] - b[0]) > 1e-5 || Math.abs(a[1] - b[1]) > 1e-5;
  });
  q = q.filter((b, i) => {
    const a = q[mod(i - 1, q.length)]!;
    const c = q[(i + 1) % q.length]!;
    return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > eps * 0.01 || (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0;
  });
  return q;
}
