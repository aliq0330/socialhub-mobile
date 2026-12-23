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

export class MeshBuilder {
  private p: number[] = [];
  private n: number[] = [];
  private t: number[] = [];
  private e: number[] = [];
  private i: number[] = [];

  get empty(): boolean {
    return this.i.length === 0;
  }
  get vertices(): number {
    return this.p.length / 3;
  }

  vertex(p: V3, n: V3, u: number, v: number, tag: Tag): number {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0);
    this.t.push(u, v);
    this.e.push(tag.mat, tag.room, tag.cut ?? 0, tag.leaf ?? 0);
    return this.p.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.i.push(a, b, c);
  }

  /** Triangles of points that already exist, turned so that they look along `n`. */
  face(ids: readonly number[], n: V3): void {
    for (let k = 1; k + 1 < ids.length; k++) {
      const [a, b, c] = [ids[0]!, ids[k]!, ids[k + 1]!];
      const at = (q: number, o: number) => this.p[q * 3 + o]!;
      const ux = at(b, 0) - at(a, 0);
      const uy = at(b, 1) - at(a, 1);
      const uz = at(b, 2) - at(a, 2);
      const vx = at(c, 0) - at(a, 0);
      const vy = at(c, 1) - at(a, 1);
      const vz = at(c, 2) - at(a, 2);
      const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
      if (d >= 0) this.i.push(a, b, c);
      else this.i.push(a, c, b);
    }
  }

  /** A flat four-cornered patch a-b-c-d; texture runs with a -> b (u) and a -> d (v), cut into pieces of at most `step` metres. */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, tag: Tag, u0 = 0, v0 = 0, step = 0, swap = false): void {
    const L = (p: V3, q: V3) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const w = L(a, b);
    const h = L(a, d);
    const nu = step ? Math.max(1, Math.ceil(w / step)) : 1;
    const nv = step ? Math.max(1, Math.ceil(h / step)) : 1;
    const ids: number[] = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const s = i / nu;
        const t = j / nv;
        const at = (k: 0 | 1 | 2) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t;
        const u = u0 + s * w;
        const v = v0 + t * h;
        ids.push(this.vertex([at(0), at(1), at(2)], n, swap ? v : u, swap ? u : v, tag));
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * (nu + 1) + i;
      this.face([ids[k]!, ids[k + 1]!, ids[k + nu + 2]!, ids[k + nu + 1]!], n);
    }
  }

  /** A box from its middle: half sizes along three directions (x, y, z axes of the box). Wood runs along its longest side. */
  box(m: V3, x: V3, y: V3, z: V3, h: V3, tag: Tag, skip = ''): void {
    const axes = [x, y, z];
    const sides: [string, number, number, number, number][] = [['r', 0, 1, 1, 2], ['l', 0, -1, 1, 2], ['t', 1, 1, 0, 2], ['b', 1, -1, 0, 2], ['f', 2, 1, 0, 1], ['k', 2, -1, 0, 1]];
    for (const [name, k, s, p, q] of sides) {
      if (skip.includes(name)) continue;
      const n = axes[k]!.map((v) => v * s) as unknown as V3;
      const at = (i: number, j: number): V3 => [0, 1, 2].map((o) => m[o]! + axes[k]![o]! * s * h[k]! + axes[p]![o]! * i * h[p]! + axes[q]![o]! * j * h[q]!) as unknown as V3;
      this.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), n, tag, m[0] + m[2] + k, m[1], 0, h[p]! > h[q]!);
    }
  }

  build(): MeshData {
    return { position: Float32Array.from(this.p), normal: Int8Array.from(this.n), uv: Float32Array.from(this.t), part: Float32Array.from(this.e), index: Uint32Array.from(this.i) };
  }
}

/** Straight box between two points on plan, `t` wide, from y0 to y1. */
export function bar(b: MeshBuilder, ax: number, az: number, bx: number, bz: number, t: number, y0: number, y1: number, tag: Tag, skip = ''): void {
  const L = Math.hypot(bx - ax, bz - az);
  if (L < 1e-4 || y1 - y0 < 1e-4) return;
  const dx = (bx - ax) / L;
  const dz = (bz - az) / L;
  b.box([(ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2], [dx, 0, dz], [0, 1, 0], [-dz, 0, dx], [L / 2, (y1 - y0) / 2, t / 2], tag, skip);
}
