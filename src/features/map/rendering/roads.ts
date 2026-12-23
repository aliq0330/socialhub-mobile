/** The streets as they lie on the ground: their height at every step, so that the carriageway, the lamps and the cars all agree. */
import { heightAt, type Ground } from '../engine/ground.ts';
import { streetsOf, trace, type P2, type Street } from '../engine/streets.ts';
import { crossing } from './flora.ts';
import { M, type Kit, type Stuff } from './kit.ts';

export interface Road {
  street: Street;
  p: readonly P2[];
  /** Height of the carriageway and the way gone at every point. */
  y: readonly number[];
  at: readonly number[];
  long: number;
}
const STEP = 1.6;
const made = new WeakMap<Ground, Road[]>();
export function roadsOf(g: Ground): Road[] {
  let r = made.get(g);
  if (r) return r;
  r = streetsOf(g.n).map((street) => {
    const p = trace(street, STEP);
    const half = street.wide / 2 + 0.9;
    const raw = p.map(([x, z], i) => {
      const [ax, az] = p[Math.max(0, i - 1)]!, [bx, bz] = p[Math.min(p.length - 1, i + 1)]!;
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      // as high as the highest ground under it, so that no grass looks through
      let y = -9;
      for (const s of [-1, -0.6, -0.25, 0, 0.25, 0.6, 1]) y = Math.max(y, heightAt(g, x + nx * half * s, z + nz * half * s));
      return y;
    });
    const y = raw.map((v, i) => Math.max(v, ((raw[i - 1] ?? v) + (raw[i + 1] ?? v)) / 2) + 0.06);
    let long = 0;
    const at = p.map((q, i) => (long += i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0));
    return { street, p, y, at, long };
  });
  made.set(g, r);
  return r;
}
/** A place on the road: how far along, and how far to the right of its middle. */
export function along(r: Road, way: number, right = 0): { x: number; y: number; z: number; dx: number; dz: number } {
  let lo = 0, hi = r.at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (r.at[mid]! <= way) lo = mid;
    else hi = mid;
  }
  const f = Math.max(0, Math.min(1, (way - r.at[lo]!) / Math.max(0.001, r.at[hi]! - r.at[lo]!)));
  const [ax, az] = r.p[lo]!, [bx, bz] = r.p[hi]!;
  const l = Math.hypot(bx - ax, bz - az) || 1;
  const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
  return { x: ax + (bx - ax) * f - dz * right, y: r.y[lo]! + (r.y[hi]! - r.y[lo]!) * f, z: az + (bz - az) * f + dx * right, dx, dz };
}

/** A strip along the road between two distances from its middle; with `deep` its sides go down into the ground. */
function strip(k: Kit, r: Road, half: number, lift: number, color: string, stuff: Stuff, deep = 0): void {
  let last: number[][] | null = null;
  const n = r.p.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = r.p[Math.max(0, i - 1)]!, [bx, bz] = r.p[Math.min(n - 1, i + 1)]!;
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / l) * half, nz = ((bx - ax) / l) * half;
    const [x, z] = r.p[i]!;
    const y = r.y[i]! + lift;
    const now = [[x + nx, y, z + nz], [x - nx, y, z - nz], [x + nx, y - deep, z + nz], [x - nx, y - deep, z - nz]];
    if (last) {
      k.as(stuff).face(color, last[0]!, now[1]!, last[1]!).as(stuff).face(color, last[0]!, now[0]!, now[1]!);
      if (deep) {
        k.as(M.rock).face('#B3A999', last[0]!, last[2]!, now[2]!).as(M.rock).face('#B3A999', last[0]!, now[2]!, now[0]!);
        k.as(M.rock).face('#B3A999', last[1]!, now[3]!, last[3]!).as(M.rock).face('#B3A999', last[1]!, now[1]!, now[3]!);
      }
    }
    last = now;
  }
}
/** Streets with pavements, white lines and crossings for walkers. */
export function* drawRoads(k: Kit, g: Ground): Generator<void> {
  const all = roadsOf(g);
  for (const r of all) strip(k, r, r.street.wide / 2 + 0.95, 0.02, '#D3CBBC', M.paving, 0.7);
  yield;
  for (const r of all) strip(k, r, r.street.wide / 2, 0.055, '#6E7178', M.asphalt);
  yield;
  for (const r of all) {
    const w = r.street.wide;
    if (w < 2.7) continue;
    let open = false;
    for (let s = 1.2; s < r.long - 1.2; s += 2.4) {
      const q = along(r, s);
      const ry = Math.atan2(-q.dz, q.dx);
      if (crossing(g.n, r.street, q.x, q.z, 1.1)) {
        // stripes where the street meets another one
        const back = along(r, s - 1.5);
        if (open && !crossing(g.n, r.street, back.x, back.z, 0.5)) stripes(k, r, s - 1.5, w);
        open = false;
        continue;
      }
      const slope = (along(r, s + 0.6).y - along(r, s - 0.6).y) / 1.2;
      if (!open && s > 3) stripes(k, r, s + 0.5, w);
      else k.box(1.1, 0.02, 0.13, '#F3EFE2', q.x, q.y + 0.065, q.z, slope ? { ry, rz: Math.atan(slope) } : { ry });
      open = true;
    }
    yield;
  }
}
function stripes(k: Kit, r: Road, way: number, w: number): void {
  if (w < 2.9) return;
  const q = along(r, way);
  const n = Math.floor((w - 0.4) / 0.5);
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 0.5;
    k.box(0.85, 0.02, 0.26, '#F3EFE2', q.x - q.dz * o, q.y + 0.062, q.z + q.dx * o, { ry: Math.atan2(-q.dz, q.dx) });
  }
}
