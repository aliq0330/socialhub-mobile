import type { GeoBuf } from './world.ts';

/** Shapes of the scenery that are no boxes: hanging cables, domes and towers, arches, cloth, trees, slopes. Looks only. */
export type V3 = [number, number, number];
export type Tint = readonly [number, number, number];

/** A four-sided face; `both` = seen from both sides. */
export function face(buf: GeoBuf, p: readonly [V3, V3, V3, V3], n: V3, uv: readonly (readonly [number, number])[], col: Tint, both = false): void {
  const base = buf.pos.length / 3;
  p.forEach((v, i) => {
    buf.pos.push(...v);
    buf.nor.push(...n);
    buf.uv.push(...(uv[i] as readonly [number, number]));
    buf.col.push(...col);
  });
  buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  if (both) buf.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

const cross = (a: V3, b: V3, c: V3): V3 => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as V3;
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as V3;
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

/** A flat face with its own normal and world-sized picture. */
export function slab(buf: GeoBuf, a: V3, b: V3, c: V3, d: V3, scale: number, col: Tint = [1, 1, 1], both = false): void {
  const n = cross(a, b, c);
  const ax = Math.abs(n[0]);
  const ay = Math.abs(n[1]);
  const az = Math.abs(n[2]);
  const uv = ([a, b, c, d] as V3[]).map((p) => (ay >= ax && ay >= az ? [p[0] / scale, p[2] / scale] : ax > az ? [p[2] / scale, p[1] / scale] : [p[0] / scale, p[1] / scale]) as [number, number]);
  face(buf, [a, b, c, d], n, uv, col, both);
}

/** A sagging pair of thin crossed ribbons. */
export function cable(buf: GeoBuf, a: V3, b: V3, sag: number, w = 0.018, col: Tint = [0.12, 0.12, 0.14], n = 12): void {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  const px = (-(b[2] - a[2]) / len) * w;
  const pz = ((b[0] - a[0]) / len) * w;
  const p = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) {
    const q = [p(i / n), p((i + 1) / n)];
    for (const [ox, oy, oz] of [[px, 0, pz], [0, w, 0]] as const) {
      const base = buf.pos.length / 3;
      for (const [e, sgn] of [[0, -1], [1, -1], [1, 1], [0, 1]] as const) {
        const v = q[e] as V3;
        buf.pos.push(v[0] + ox * sgn, v[1] + oy * sgn, v[2] + oz * sgn);
        buf.nor.push(0, 1, 0);
        buf.uv.push(0.5, 0.5);
        buf.col.push(...col);
      }
      buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
}

/** A round body: `profile` = [radius, height] from the foot up. */
export function turned(buf: GeoBuf, x: number, y: number, z: number, profile: readonly (readonly [number, number])[], sides: number, scale: number, col: Tint = [1, 1, 1], flat = false): void {
  const at = (i: number, k: number): V3 => {
    const a = (i / sides) * Math.PI * 2;
    const [r, h] = profile[k] as readonly [number, number];
    return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
  };
  let along = 0;
  for (let k = 0; k + 1 < profile.length; k++) {
    const [r0, h0] = profile[k] as readonly [number, number];
    const [r1, h1] = profile[k + 1] as readonly [number, number];
    const len = Math.hypot(r1 - r0, h1 - h0);
    if (len < 1e-4) continue;
    const ny = (r0 - r1) / len;
    const nr = (h1 - h0) / len;
    const wide = (Math.PI * 2 * Math.max(r0, r1)) / sides;
    for (let i = 0; i < sides; i++) {
      const uv = [[(i * wide) / scale, along / scale], [((i + 1) * wide) / scale, along / scale], [((i + 1) * wide) / scale, (along + len) / scale], [(i * wide) / scale, (along + len) / scale]] as const;
      const base = buf.pos.length / 3;
      const p = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)] as const;
      p.forEach((v, q) => {
        const a = ((flat ? i + 0.5 : q === 1 || q === 2 ? i + 1 : i) / sides) * Math.PI * 2;
        buf.pos.push(...v);
        buf.nor.push(Math.cos(a) * nr, ny, Math.sin(a) * nr);
        buf.uv.push(...(uv[q] as readonly [number, number]));
        buf.col.push(...col);
      });
      buf.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    along += len;
  }
}

/** A round roof of `n` rings; `point` > 0 pulls the top up (an onion). */
export function dome(buf: GeoBuf, x: number, y: number, z: number, r: number, high: number, sides: number, scale: number, col: Tint = [1, 1, 1], point = 0, n = 6): void {
  const p: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    p.push([Math.cos(a) * r, Math.sin(a) * high + point * (i / n) ** 6]);
  }
  turned(buf, x, y, z, p, sides, scale, col);
}

/** The wall over an opening, cut round (a little pointed) below: from `a` to `b` along x or z, thick from `t0` to `t1`. */
export function arch(buf: GeoBuf, axis: 'x' | 'z', a: number, b: number, spring: number, top: number, t0: number, t1: number, scale: number, col: Tint = [1, 1, 1]): void {
  const n = 10;
  const p = (u: number, y: number, t: number): V3 => (axis === 'x' ? [u, y, t] : [t, y, u]);
  const rise = Math.min(top - spring - 0.12, (b - a) * 0.55);
  const curve = (k: number): [number, number] => {
    const c = k / n;
    const s = Math.abs(c * 2 - 1);
    return [a + (b - a) * c, spring + rise * Math.sqrt(Math.max(0, 1 - s ** 2.3)) * (1 - 0.1 * s)];
  };
  for (let k = 0; k < n; k++) {
    const [u0, y0] = curve(k);
    const [u1, y1] = curve(k + 1);
    slab(buf, p(u0, y0, t1), p(u1, y1, t1), p(u1, top, t1), p(u0, top, t1), scale, col, true);
    slab(buf, p(u1, y1, t0), p(u0, y0, t0), p(u0, top, t0), p(u1, top, t0), scale, col, true);
    const under: Tint = [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8];
    slab(buf, p(u0, y0, t0), p(u1, y1, t0), p(u1, y1, t1), p(u0, y0, t1), scale, under, true);
  }
}

/** A cloth between two edges (a→b and d→c), hanging through in the middle, in `stripes`. Light from above, darker from below. */
export function cloth(buf: GeoBuf, a: V3, b: V3, c: V3, d: V3, sag: number, stripes: readonly Tint[], scale = 1.4): void {
  const nu = stripes.length;
  const nv = 6;
  const at = (u: number, v: number): V3 => {
    const m = (i: 0 | 1 | 2) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v;
    return [m(0), m(1) - sag * 4 * v * (1 - v) - sag * 0.35 * Math.sin(u * Math.PI), m(2)];
  };
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const q = [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)] as [V3, V3, V3, V3];
      let n = cross(q[0], q[1], q[2]);
      if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
      const uv = q.map((p) => [(p[0] + p[1]) / scale, (p[2] + p[1]) / scale] as [number, number]);
      const s = stripes[i] as Tint;
      const up = cross(q[0], q[1], q[2])[1] > 0;
      face(buf, up ? q : [q[3], q[2], q[1], q[0]], n, up ? uv : [...uv].reverse(), s);
      // The underside glows with the sun behind it.
      face(buf, up ? [q[3], q[2], q[1], q[0]] : q, n, up ? [...uv].reverse() : uv, [s[0] * 0.5, s[1] * 0.45, s[2] * 0.4]);
    }
}

export interface Tree {
  x: number;
  y: number;
  z: number;
  /** One of the four pictures of the map's trees.jpg. */
  cell: 0 | 1 | 2 | 3;
  /** Height of the whole picture, metres. */
  h: number;
  /** Turn, radians. */
  turn: number;
  tone?: number;
}

/** Two crossed pictures per tree, lit from above like leaves. */
export function treeGeometry(trees: readonly Tree[]): GeoBuf {
  const buf: GeoBuf = { pos: [], nor: [], uv: [], col: [], idx: [] };
  for (const t of trees) {
    const u = (t.cell % 2) * 0.25;
    const v = Math.floor(t.cell / 2) * 0.5;
    for (const a of [t.turn, t.turn + Math.PI / 2]) {
      const dx = (Math.cos(a) * t.h) / 2;
      const dz = (Math.sin(a) * t.h) / 2;
      const k = t.tone ?? 1;
      face(
        buf,
        [[t.x - dx, t.y - 0.04, t.z - dz], [t.x + dx, t.y - 0.04, t.z + dz], [t.x + dx, t.y - 0.04 + t.h, t.z + dz], [t.x - dx, t.y - 0.04 + t.h, t.z - dz]],
        [0, 1, 0],
        [[u + 0.002, v + 0.498], [u + 0.248, v + 0.498], [u + 0.248, v + 0.002], [u + 0.002, v + 0.002]],
        [k, k, k],
        true,
      );
    }
  }
  return buf;
}
