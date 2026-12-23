/** Cuts floors of any outline into small patches: the light is worked out at their corners. Flat areas, holes for stairs. */
import { ShapeUtils, Vector2 } from 'three';
import { areaOf, boundsOf, inside, simplify } from '../engine/geom.ts';
import type { Pt } from '../engine/types.ts';
import type { MeshBuilder, Tag } from './mesh.ts';

/** The part of an outline on one side of a line: keep points with axis value >= v (`up`) or <= v. */
function half(p: readonly Pt[], axis: 0 | 1, v: number, up: boolean): Pt[] {
  const out: Pt[] = [];
  const s = up ? 1 : -1;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    const da = (a[axis] - v) * s;
    const db = (b[axis] - v) * s;
    if (da >= 0) out.push(a);
    if (da > 0 !== db > 0 && da !== 0 && db !== 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

const lines = (lo: number, hi: number, step: number, extra: readonly number[]): number[] => {
  const v = [lo, hi, ...extra.filter((e) => e > lo && e < hi)];
  for (let x = Math.ceil(lo / step) * step; x < hi; x += step) v.push(x);
  v.sort((a, b) => a - b);
  return v.filter((x, i) => i === 0 || x - v[i - 1]! > 1e-3 || x === hi);
};

export type Tri = readonly [Pt, Pt, Pt];

/** Triangles of an outline without its holes, no longer than `step` along x and z. */
export function tessellate(poly: readonly Pt[], holes: readonly (readonly Pt[])[], step: number): Tri[] {
  const b = boundsOf(poly);
  const holesHere = holes.filter((h) => {
    const r = boundsOf(h);
    return r.x0 < b.x1 && r.x1 > b.x0 && r.z0 < b.z1 && r.z1 > b.z0;
  });
  const xs = lines(b.x0, b.x1, step, holesHere.flatMap((h) => h.map((p) => p[0])));
  const zs = lines(b.z0, b.z1, step, holesHere.flatMap((h) => h.map((p) => p[1])));
  const out: Tri[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const [x0, x1] = [xs[i]!, xs[i + 1]!];
    // only cells that an edge of the outline runs through have to be cut; all others are whole or not there
    const near = poly.flatMap((p, k) => {
      const q = poly[(k + 1) % poly.length]!;
      return Math.max(p[0], q[0]) > x0 + 1e-6 && Math.min(p[0], q[0]) < x1 - 1e-6 ? [[Math.min(p[1], q[1]) - 1e-6, Math.max(p[1], q[1]) + 1e-6] as const] : [];
    });
    let strip: Pt[] | null = null;
    for (let j = 0; j + 1 < zs.length; j++) {
      const [z0, z1] = [zs[j]!, zs[j + 1]!];
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (!near.some((e) => e[1] > z0 + 2e-6 && e[0] < z1 - 2e-6)) {
        if (!inside(poly, mx, mz)) continue;
        const [a, c] = [[x0, z0] as Pt, [x1, z1] as Pt];
        push(out, [a, [x1, z0], c], holesHere), push(out, [a, c, [x0, z1]], holesHere);
        continue;
      }
      strip ??= half(half(poly, 0, x0, true), 0, x1, false);
      if (strip.length < 3) break;
      const cell = simplify(half(half(strip, 1, z0, true), 1, z1, false));
      if (cell.length < 3 || Math.abs(areaOf(cell)) < 1e-6) continue;
      if (cell.length === 4 && Math.abs(Math.abs(areaOf(cell)) - (x1 - x0) * (z1 - z0)) < 1e-6) push(out, [cell[0]!, cell[1]!, cell[2]!], holesHere), push(out, [cell[0]!, cell[2]!, cell[3]!], holesHere);
      else for (const [p, q, r] of ShapeUtils.triangulateShape(cell.map((c) => new Vector2(c[0], c[1])), [])) push(out, [cell[p!]!, cell[q!]!, cell[r!]!], holesHere);
    }
  }
  return out;
}

function push(out: Tri[], t: Tri, holes: readonly (readonly Pt[])[]): void {
  const x = (t[0][0] + t[1][0] + t[2][0]) / 3;
  const z = (t[0][1] + t[1][1] + t[2][1]) / 3;
  if (!holes.some((h) => inside(h, x, z))) out.push(t);
}

/** Lays an outline flat at height y, seen from above (`up`) or from below. */
export function flat(b: MeshBuilder, poly: readonly Pt[], holes: readonly (readonly Pt[])[], y: number, up: boolean, tag: Tag, step = 0.5, turned = false): void {
  const ids = new Map<number, number>();
  const n = [0, up ? 1 : -1, 0] as const;
  const at = (p: Pt) => {
    const key = Math.round(p[0] * 1000) * 4_194_304 + Math.round(p[1] * 1000);
    let i = ids.get(key);
    if (i === undefined) {
      i = b.vertex([p[0], y, p[1]], n, turned ? p[1] : p[0], turned ? p[0] : p[1], tag);
      ids.set(key, i);
    }
    return i;
  };
  for (const t of tessellate(poly, holes, step)) b.face([at(t[0]), at(t[1]), at(t[2])], n);
}

/** The upright band around an outline. `out`: seen from outside. */
export function band(b: MeshBuilder, poly: readonly Pt[], y0: number, y1: number, tag: Tag, out = true, step = 0.8): void {
  const s = (areaOf(poly) > 0 ? 1 : -1) * (out ? 1 : -1);
  let u = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 1e-4) continue;
    const n = [((q[1] - p[1]) / L) * s, 0, (-(q[0] - p[0]) / L) * s] as const;
    b.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], n, tag, u, y0, step);
    u += L;
  }
}
