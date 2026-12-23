import type { Finish } from '../engine/types.ts';

export type V3 = readonly [number, number, number];

/** Numbers of one mesh of the building, in the layout its shader reads (rendering/materials.ts). */
export interface MeshData {
  position: Float32Array;
  normal: Int8Array;
  /** Metres on the surface. */
  uv: Float32Array;
  /** Row of the material table, room number, wall for the cutaway (0 = none), moving leaf (0 = none). */
  part: Float32Array;
  index: Uint32Array;
}

/** Gives every finish of the building its row in the material table. */
export class MaterialRows {
  readonly list: Finish[] = [];
  private readonly rows = new Map<string, number>();

  row(f: Finish): number {
    const key = `${f.s}${f.c}`;
    let r = this.rows.get(key);
    if (r === undefined) {
      r = this.list.length;
      this.rows.set(key, r);
      this.list.push(f);
    }
    return r;
  }
}

export interface Tag {
  mat: number;
  room: number;
  cut?: number;
  leaf?: number;
}

/** Directions of the six faces of a box: name, axis, which way, the two axes across. */
const FACES = [['r', 0, 1, 1, 2], ['l', 0, -1, 1, 2], ['t', 1, 1, 0, 2], ['b', 1, -1, 0, 2], ['f', 2, 1, 0, 1], ['k', 2, -1, 0, 1]] as const;

/** Collects one mesh. It writes into flat arrays that grow by themselves: a wall that follows a finger is built again many times a second. */
export class MeshBuilder {
  private p = new Float32Array(256 * 3);
  private n = new Int8Array(256 * 4);
  private t = new Float32Array(256 * 2);
  private e = new Float32Array(256 * 4);
  private i = new Uint32Array(512);
  private verts = 0;
  private corners = 0;

  get empty(): boolean {
    return this.corners === 0;
  }
  get vertices(): number {
    return this.verts;
  }

  private put(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, tag: Tag): number {
    const k = this.verts;
    if ((k + 1) * 3 > this.p.length) {
      this.p = longer(this.p, Float32Array);
      this.n = longer(this.n, Int8Array);
      this.t = longer(this.t, Float32Array);
      this.e = longer(this.e, Float32Array);
    }
    const { p, n, t, e } = this;
    const a = k * 3;
    p[a] = x;
    p[a + 1] = y;
    p[a + 2] = z;
    t[k * 2] = u;
    t[k * 2 + 1] = v;
    const b = k * 4;
    n[b] = Math.round(nx * 127);
    n[b + 1] = Math.round(ny * 127);
    n[b + 2] = Math.round(nz * 127);
    e[b] = tag.mat;
    e[b + 1] = tag.room;
    e[b + 2] = tag.cut ?? 0;
    e[b + 3] = tag.leaf ?? 0;
    this.verts = k + 1;
    return k;
  }
  vertex(p: V3, n: V3, u: number, v: number, tag: Tag): number {
    return this.put(p[0], p[1], p[2], n[0], n[1], n[2], u, v, tag);
  }

  triangle(a: number, b: number, c: number): void {
    if (this.corners + 3 > this.i.length) this.i = longer(this.i, Uint32Array);
    const o = this.corners;
    this.i[o] = a;
    this.i[o + 1] = b;
    this.i[o + 2] = c;
    this.corners = o + 3;
  }

  /** One triangle, turned so that it looks along (nx, ny, nz). */
  private turned(a: number, b: number, c: number, nx: number, ny: number, nz: number): void {
    const p = this.p;
    const [i, j, k] = [a * 3, b * 3, c * 3];
    const x = p[i]!;
    const y = p[i + 1]!;
    const z = p[i + 2]!;
    const ux = p[j]! - x;
    const uy = p[j + 1]! - y;
    const uz = p[j + 2]! - z;
    const vx = p[k]! - x;
    const vy = p[k + 1]! - y;
    const vz = p[k + 2]! - z;
    if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz >= 0) this.triangle(a, b, c);
    else this.triangle(a, c, b);
  }
  /** Triangles of points that already exist, turned so that they look along `n`. */
  face(ids: readonly number[], n: V3): void {
    for (let k = 1; k + 1 < ids.length; k++) this.turned(ids[0]!, ids[k]!, ids[k + 1]!, n[0], n[1], n[2]);
  }

  /** A flat four-cornered patch a-b-c-d; texture runs with a -> b (u) and a -> d (v), cut into pieces of at most `step` metres. */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, tag: Tag, u0 = 0, v0 = 0, step = 0, swap = false): void {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const nu = step ? Math.max(1, Math.ceil(w / step)) : 1;
    const nv = step ? Math.max(1, Math.ceil(h / step)) : 1;
    const first = this.verts;
    for (let j = 0; j <= nv; j++) {
      const t = j / nv;
      const v = v0 + t * h;
      for (let i = 0; i <= nu; i++) {
        const s = i / nu;
        const [ka, kb, kc, kd] = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
        const u = u0 + s * w;
        this.put(a[0] * ka + b[0] * kb + c[0] * kc + d[0] * kd, a[1] * ka + b[1] * kb + c[1] * kc + d[1] * kd, a[2] * ka + b[2] * kb + c[2] * kc + d[2] * kd, n[0], n[1], n[2], swap ? v : u, swap ? u : v, tag);
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.patch(first + j * (nu + 1) + i, nu + 1, n[0], n[1], n[2]);
  }
  /** The two triangles of four neighbours in a grid whose lines are `row` long. */
  private patch(k: number, row: number, nx: number, ny: number, nz: number): void {
    this.turned(k, k + 1, k + row + 1, nx, ny, nz);
    this.turned(k, k + row + 1, k + row, nx, ny, nz);
  }

  /** A box from its middle: half sizes along three directions (x, y, z axes of the box). Wood runs along its longest side. */
  box(m: V3, x: V3, y: V3, z: V3, h: V3, tag: Tag, skip = ''): void {
    const axes = [x, y, z] as const;
    for (const [name, k, s, i, j] of FACES) {
      if (skip && skip.includes(name)) continue;
      const [N, P, Q] = [axes[k], axes[i], axes[j]];
      const [hk, hi, hj] = [h[k] * s, h[i], h[j]];
      const [nx, ny, nz] = [N[0] * s, N[1] * s, N[2] * s];
      const cx = m[0] + N[0] * hk;
      const cy = m[1] + N[1] * hk;
      const cz = m[2] + N[2] * hk;
      const [ax, ay, az] = [P[0] * hi, P[1] * hi, P[2] * hi];
      const [bx, by, bz] = [Q[0] * hj, Q[1] * hj, Q[2] * hj];
      const wide = 2 * Math.hypot(ax, ay, az);
      const high = 2 * Math.hypot(bx, by, bz);
      const u0 = m[0] + m[2] + k;
      const v0 = m[1];
      const swap = hi > hj;
      const first = this.verts;
      for (let q = 0; q < 4; q++) {
        const e = q & 1 ? 1 : -1;
        const f = q & 2 ? 1 : -1;
        const u = e > 0 ? u0 + wide : u0;
        const v = f > 0 ? v0 + high : v0;
        this.put(cx + ax * e + bx * f, cy + ay * e + by * f, cz + az * e + bz * f, nx, ny, nz, swap ? v : u, swap ? u : v, tag);
      }
      this.patch(first, 2, nx, ny, nz);
    }
  }

  build(): MeshData {
    const v = this.verts;
    return { position: this.p.slice(0, v * 3), normal: this.n.slice(0, v * 4), uv: this.t.slice(0, v * 2), part: this.e.slice(0, v * 4), index: this.i.slice(0, this.corners) };
  }
}

function longer<T extends Float32Array | Int8Array | Uint32Array>(old: T, Kind: new (n: number) => T): T {
  const next = new Kind(old.length * 2);
  next.set(old);
  return next;
}

/** Straight box between two points on plan, `t` wide, from y0 to y1. */
export function bar(b: MeshBuilder, ax: number, az: number, bx: number, bz: number, t: number, y0: number, y1: number, tag: Tag, skip = ''): void {
  const L = Math.hypot(bx - ax, bz - az);
  if (L < 1e-4 || y1 - y0 < 1e-4) return;
  const dx = (bx - ax) / L;
  const dz = (bz - az) / L;
  b.box([(ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2], [dx, 0, dz], [0, 1, 0], [-dz, 0, dx], [L / 2, (y1 - y0) / 2, t / 2], tag, skip);
}
