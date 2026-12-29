/**
 * Collects coloured pieces into one mesh, as plain numbers: no three.js objects per piece, so a whole neighbourhood is made in a moment and can be
 * tested in Node. Every surface keeps its own corners (a four-sided one has four, not six). Colours are kept as the square root of their linear value (the material squares them again), so
 * that dark ones survive eight bits; the fourth byte says how much the piece glows by itself at night. The fourth byte of the direction says what the
 * piece is made of (`M`): the material draws tiles, bricks, grass ... from that, without any picture.
 */
export interface Solid {
  position: Float32Array;
  /** x, y, z and the stuff it is made of. */
  normal: Int8Array;
  color: Uint8Array;
  /** Corners. */
  count: number;
  /** Three corners of every triangle, the large pieces first. */
  index: Uint32Array;
  /** So much of the index are the pieces of at least `SIZES[i]` metres; the last number is all of it. From far away the rest is left out. */
  cuts: readonly number[];
}
/** Classes of pieces by their size. */
export const SIZES = [2.4, 1.2, 0.6, 0.3, 0] as const;
/** How much of a mesh is worth drawing when `least` metres are the smallest thing one can see. */
export function worth(cuts: readonly number[], least: number): number {
  for (let i = 0; i < SIZES.length; i++) if (SIZES[i]! <= least) return cuts[i]!;
  return cuts[cuts.length - 1]!;
}
/** What a piece is made of. The numbers stand in the shader too (`paint.ts`). */
export const M = { plain: 0, grass: 1, tile: 2, plaster: 3, brick: 4, wood: 5, glass: 6, asphalt: 7, pool: 8, paving: 9, leaf: 10, sand: 11, rock: 12, snow: 13, fall: 14, hedge: 15, room: 16, cobble: 17 } as const;
export type Stuff = (typeof M)[keyof typeof M];

const srgb = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const known = new Map<string, readonly [number, number, number]>();
/** `#rrggbb` as three bytes, ready for the mesh. */
export function bytesOf(hex: string): readonly [number, number, number] {
  let c = known.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.sqrt(srgb(v / 255)) * 255)) as unknown as readonly [number, number, number];
    known.set(hex, c);
  }
  return c;
}

export interface Turn {
  rx?: number;
  ry?: number;
  rz?: number;
  glow?: number;
}

type Frame = readonly [c: number, s: number, x: number, y: number, z: number, k: number];

const T = (1 + Math.sqrt(5)) / 2;
const ICO = [-1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, 0, 0, -1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, T, 0, -1, T, 0, 1, -T, 0, -1, -T, 0, 1];
const FACES = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
const balls = new Map<number, Float32Array>();
function ballOf(detail: number): Float32Array {
  let b = balls.get(detail);
  if (b) return b;
  const out: number[] = [];
  const unit = (v: number[]) => {
    const l = Math.hypot(v[0]!, v[1]!, v[2]!);
    return v.map((q) => q / l);
  };
  const cut = (a: number[], c: number[], d: number[], n: number) => {
    if (n === 0) {
      out.push(...a, ...c, ...d);
      return;
    }
    const mid = (p: number[], q: number[]) => unit([p[0]! + q[0]!, p[1]! + q[1]!, p[2]! + q[2]!]);
    const ab = mid(a, c);
    const bc = mid(c, d);
    const ca = mid(d, a);
    cut(a, ab, ca, n - 1);
    cut(ab, c, bc, n - 1);
    cut(ca, bc, d, n - 1);
    cut(ab, bc, ca, n - 1);
  };
  const at = (i: number) => unit([ICO[i * 3]!, ICO[i * 3 + 1]!, ICO[i * 3 + 2]!]);
  for (let i = 0; i < 60; i += 3) cut(at(FACES[i]!), at(FACES[i + 1]!), at(FACES[i + 2]!), detail);
  b = Float32Array.from(out);
  balls.set(detail, b);
  return b;
}

const PLAIN: Turn = {};

export class Kit {
  private p = new Float32Array(9 * 1024);
  private n = new Int8Array(12 * 1024);
  private c = new Uint8Array(12 * 1024);
  private k = 0;
  private x = new Uint32Array(6 * 1024);
  private i = 0;
  /** Where in the index each piece begins, and its class. */
  private starts: number[] = [];
  private kinds: number[] = [];
  private lo = 0;
  private f: Frame = [1, 0, 0, 0, 0, 1];
  private readonly stack: Frame[] = [];
  // the piece being made: its place, its turn, its colour, what it is made of, and the height under which it is darker (soft shade at the foot)
  private o = { x: 0, y: 0, z: 0, m: null as number[] | null, r: 0, g: 0, b: 0, a: 0, k: 0, low: -1e9 };
  private next: Stuff = 0;

  /** The next piece is made of this. */
  as(stuff: Stuff): this {
    this.next = stuff;
    return this;
  }

  /** Everything until `up()` stands at this place, turned and scaled. */
  at(x: number, y: number, z: number, ry = 0, s = 1): this {
    const [c, sn, fx, fy, fz, k] = this.f;
    this.stack.push(this.f);
    const co = Math.cos(ry);
    const si = Math.sin(ry);
    this.f = [c * co - sn * si, sn * co + c * si, fx + k * (c * x + sn * z), fy + k * y, fz + k * (c * z - sn * x), k * s];
    return this;
  }
  up(): this {
    this.f = this.stack.pop()!;
    return this;
  }
  get corners(): number {
    return this.k;
  }

  /** The size of the piece made last: the mean of its two longer sides, so that a long thin line counts as small. */
  private close(): void {
    const n = this.starts.length - 1;
    if (n < 0 || this.kinds[n] !== -1) return;
    if (this.starts[n] === this.i) {
      this.starts.pop();
      this.kinds.pop();
      return;
    }
    const p = this.p;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let q = this.lo * 3; q < this.k * 3; q += 3) {
      const x = p[q]!, y = p[q + 1]!, z = p[q + 2]!;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    const a = x1 - x0, b = y1 - y0, c = z1 - z0;
    const size = Math.sqrt(Math.max(a * b, b * c, a * c));
    let kind = 0;
    while (SIZES[kind]! > size) kind++;
    this.kinds[n] = kind;
  }
  private open(kind = -1): void {
    this.close();
    this.starts.push(this.i);
    this.kinds.push(kind);
    this.lo = this.k;
  }

  private begin(color: string, x: number, y: number, z: number, t: Turn, low = -1e9): void {
    this.open();
    const [r, g, b] = bytesOf(color);
    const { rx = 0, ry = 0, rz = 0, glow = 0 } = t;
    let m: number[] | null = null;
    if (rx || ry || rz) {
      const a = Math.cos(rx), q = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
      m = [c * e, -c * f, d, a * f + q * e * d, a * e - q * f * d, -q * c, q * f - a * e * d, q * e + a * f * d, a * c];
    }
    this.o = { x, y, z, m, r, g, b, a: Math.round(glow * 255), k: this.next, low };
    this.next = 0;
  }
  private corner(x: number, y: number, z: number): void {
    const { m } = this.o;
    const dark = y < this.o.low ? 0.86 : 1;
    if (m) {
      const nx = m[0]! * x + m[1]! * y + m[2]! * z;
      const ny = m[3]! * x + m[4]! * y + m[5]! * z;
      z = m[6]! * x + m[7]! * y + m[8]! * z;
      x = nx;
      y = ny;
    }
    x += this.o.x;
    y += this.o.y;
    z += this.o.z;
    const f = this.f;
    const i = this.k * 3;
    this.p[i] = f[2] + f[5] * (f[0] * x + f[1] * z);
    this.p[i + 1] = f[3] + f[5] * y;
    this.p[i + 2] = f[4] + f[5] * (f[0] * z - f[1] * x);
    const j = this.k * 4;
    this.c[j] = this.o.r * dark;
    this.c[j + 1] = this.o.g * dark;
    this.c[j + 2] = this.o.b * dark;
    this.n[j + 3] = this.o.k;
    this.c[j + 3] = this.o.a;
    this.k++;
  }
  /** Gives the last corners the direction of the surface three of them span; false when they span none. */
  private face3(first: number, a: number, b: number, c: number): boolean {
    const p = this.p;
    a *= 3;
    b *= 3;
    c *= 3;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-9) return false;
    const n = this.n;
    const x = Math.round((nx / l) * 127), y = Math.round((ny / l) * 127), z = Math.round((nz / l) * 127);
    for (let j = first * 4; j < this.k * 4; j += 4) {
      n[j] = x;
      n[j + 1] = y;
      n[j + 2] = z;
    }
    return true;
  }
  private join(a: number, b: number, c: number): void {
    const x = this.x;
    x[this.i++] = a;
    x[this.i++] = b;
    x[this.i++] = c;
  }
  private tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): void {
    if ((this.k + 4) * 3 > this.p.length || this.i + 6 > this.x.length) this.grow();
    const o = this.k;
    this.corner(ax, ay, az);
    this.corner(bx, by, bz);
    this.corner(cx, cy, cz);
    // no surface (the tip of a cone): leave it out
    if (this.face3(o, o, o + 1, o + 2)) this.join(o, o + 1, o + 2);
    else this.k = o;
  }
  /** Rounds the last triangles: their corners look away from a point (or, with `flat`, from an upright line), in the coordinates of the piece. */
  private round(from: number, cx: number, cy: number, cz: number, flat = 0): void {
    const { m } = this.o;
    const f = this.f;
    let [ox, oy, oz] = [cx, cy, cz];
    if (m) [ox, oy, oz] = [m[0]! * cx + m[1]! * cy + m[2]! * cz, m[3]! * cx + m[4]! * cy + m[5]! * cz, m[6]! * cx + m[7]! * cy + m[8]! * cz];
    ox += this.o.x;
    oy += this.o.y;
    oz += this.o.z;
    const wx = f[2] + f[5] * (f[0] * ox + f[1] * oz), wy = f[3] + f[5] * oy, wz = f[4] + f[5] * (f[0] * oz - f[1] * ox);
    for (let q = from; q < this.k; q++) {
      const nx = this.p[q * 3]! - wx, nz = this.p[q * 3 + 2]! - wz;
      const ny = flat ? Math.hypot(nx, nz) * (flat - 1) : this.p[q * 3 + 1]! - wy;
      const l = Math.hypot(nx, ny, nz);
      // the tip of a cone looks where its side looks
      if (l < 1e-6) continue;
      this.n[q * 4] = Math.round((nx / l) * 127);
      this.n[q * 4 + 1] = Math.round((ny / l) * 127);
      this.n[q * 4 + 2] = Math.round((nz / l) * 127);
    }
  }
  /** Puts a finished mesh here (in the frame of `at`), as often as wanted: much faster than making it again. */
  put(s: Solid): this {
    while ((this.k + s.count) * 3 > this.p.length || this.i + s.index.length > this.x.length) this.grow();
    const [c, sn, fx, fy, fz, k] = this.f;
    for (let q = 0; q < s.count; q++) {
      const x = s.position[q * 3]!, y = s.position[q * 3 + 1]!, z = s.position[q * 3 + 2]!;
      const i = (this.k + q) * 3;
      this.p[i] = fx + k * (c * x + sn * z);
      this.p[i + 1] = fy + k * y;
      this.p[i + 2] = fz + k * (c * z - sn * x);
      const j = (this.k + q) * 4;
      const nx = s.normal[q * 4]!, nz = s.normal[q * 4 + 2]!;
      this.n[j] = Math.round(c * nx + sn * nz);
      this.n[j + 1] = s.normal[q * 4 + 1]!;
      this.n[j + 2] = Math.round(c * nz - sn * nx);
      this.n[j + 3] = s.normal[q * 4 + 3]!;
    }
    this.c.set(s.color.subarray(0, s.count * 4), this.k * 4);
    for (let kind = 0, q = 0; kind < SIZES.length; kind++) {
      this.open(kind);
      for (; q < s.cuts[kind]!; q++) this.x[this.i++] = s.index[q]! + this.k;
    }
    this.k += s.count;
    return this;
  }
  private quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): void {
    if ((this.k + 4) * 3 > this.p.length || this.i + 6 > this.x.length) this.grow();
    const o = this.k;
    this.corner(a[0]!, a[1]!, a[2]!);
    this.corner(b[0]!, b[1]!, b[2]!);
    this.corner(c[0]!, c[1]!, c[2]!);
    this.corner(d[0]!, d[1]!, d[2]!);
    // where two corners meet (the tip of a cone) one of the two triangles has no surface
    const two = this.face3(o, o, o + 2, o + 3);
    if (this.face3(o, o, o + 1, o + 2)) this.join(o, o + 1, o + 2);
    else if (!two) {
      this.k = o;
      return;
    }
    if (two) this.join(o, o + 2, o + 3);
  }
  private grow(): void {
    const bigger = <A extends Float32Array | Int8Array | Uint8Array | Uint32Array>(a: A, b: A): A => {
      b.set(a as never);
      return b;
    };
    this.p = bigger(this.p, new Float32Array(this.p.length * 2));
    this.n = bigger(this.n, new Int8Array(this.n.length * 2));
    this.c = bigger(this.c, new Uint8Array(this.c.length * 2));
    this.x = bigger(this.x, new Uint32Array(this.x.length * 2));
  }

  /** One free triangle (terrain). */
  face(color: string, a: readonly number[], b: readonly number[], c: readonly number[]): this {
    this.begin(color, 0, 0, 0, PLAIN);
    // part of a larger surface: never left out
    this.kinds[this.kinds.length - 1] = 0;
    this.tri(a[0]!, a[1]!, a[2]!, b[0]!, b[1]!, b[2]!, c[0]!, c[1]!, c[2]!);
    return this;
  }
  /** One flat piece with four corners, seen from the side they turn around counter-clockwise: windows, shutters, awnings. */
  sheet(color: string, a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], glow = 0): this {
    this.begin(color, 0, 0, 0, glow ? { glow } : PLAIN);
    this.quad(a, b, c, d);
    return this;
  }
  /** An upright pane looking along +z, standing on y. */
  pane(w: number, h: number, color: string, x = 0, y = 0, z = 0, glow = 0): this {
    return this.sheet(color, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], glow);
  }
  /** A box whose top is smaller than its foot: cabins of cars, boats. */
  taper(w: number, d: number, tw: number, td: number, h: number, color: string, x = 0, y = 0, z = 0, shift = 0): this {
    this.begin(color, x, y, z, PLAIN);
    const [a, c, e, f] = [w / 2, d / 2, tw / 2, td / 2];
    const v = [[-a, 0, c], [a, 0, c], [shift + e, h, f], [shift - e, h, f], [-a, 0, -c], [a, 0, -c], [shift + e, h, -f], [shift - e, h, -f]];
    this.quad(v[0]!, v[1]!, v[2]!, v[3]!);
    this.quad(v[5]!, v[4]!, v[7]!, v[6]!);
    this.quad(v[1]!, v[5]!, v[6]!, v[2]!);
    this.quad(v[4]!, v[0]!, v[3]!, v[7]!);
    this.quad(v[3]!, v[2]!, v[6]!, v[7]!);
    return this;
  }
  /** A box standing on y; turned pieces turn about their middle. */
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, t: Turn = PLAIN): this {
    this.begin(color, x, y + h / 2, z, t, h > 0.8 ? 0 : -1e9);
    const a = w / 2, b = h / 2, c = d / 2;
    const v = [[-a, -b, c], [a, -b, c], [a, b, c], [-a, b, c], [-a, -b, -c], [a, -b, -c], [a, b, -c], [-a, b, -c]];
    this.quad(v[0]!, v[1]!, v[2]!, v[3]!);
    this.quad(v[5]!, v[4]!, v[7]!, v[6]!);
    this.quad(v[1]!, v[5]!, v[6]!, v[2]!);
    this.quad(v[4]!, v[0]!, v[3]!, v[7]!);
    this.quad(v[3]!, v[2]!, v[6]!, v[7]!);
    // the underside is seen only when the piece is turned
    if (t.rx || t.rz) this.quad(v[4]!, v[5]!, v[1]!, v[0]!);
    return this;
  }
  /** A round pillar standing on y: radius at the top, at the foot. */
  cyl(top: number, foot: number, h: number, color: string, x = 0, y = 0, z = 0, n = 10, t: Turn = PLAIN): this {
    this.begin(color, x, y + h / 2, z, t, h > 0.8 && top > 0 ? 0 : -1e9);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
      const from = this.k;
      this.quad([sa * foot, -h / 2, ca * foot], [sb * foot, -h / 2, cb * foot], [sb * top, h / 2, cb * top], [sa * top, h / 2, ca * top]);
      // six sides and more look round
      if (n > 5 && !t.rx && !t.rz) this.round(from, 0, 0, 0, 1 + (foot - top) / h);
      if (top > 0) this.tri(0, h / 2, 0, sa * top, h / 2, ca * top, sb * top, h / 2, cb * top);
    }
    return this;
  }
  cone(r: number, h: number, color: string, x = 0, y = 0, z = 0, n = 6, t: Turn = PLAIN): this {
    return this.cyl(0, r, h, color, x, y, z, n, t);
  }
  ball(r: number, color: string, x = 0, y = 0, z = 0, detail = 1, t: Turn = PLAIN): this {
    this.begin(color, x, y, z, t);
    const b = ballOf(detail);
    const from = this.k;
    for (let i = 0; i < b.length; i += 9) this.tri(b[i]! * r, b[i + 1]! * r, b[i + 2]! * r, b[i + 3]! * r, b[i + 4]! * r, b[i + 5]! * r, b[i + 6]! * r, b[i + 7]! * r, b[i + 8]! * r);
    this.round(from, 0, 0, 0);
    return this;
  }
  /**
   * A crown of leaves: a ball with dents and bumps, `tall` times as high as it is wide, light above and dark below. Its corners look a little to all sides, so that the
   * light breaks on it as on leaves.
   */
  crown(r: number, color: string, x = 0, y = 0, z = 0, detail = 1, tall = 0.85, seed = 0): this {
    this.begin(color, x, y, z, PLAIN);
    const b = ballOf(detail);
    const from = this.k;
    const p = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < b.length; i += 9) {
      for (let j = 0; j < 9; j += 3) {
        const [u, v, w] = [b[i + j]!, b[i + j + 1]!, b[i + j + 2]!];
        const k = r * (0.9 + 0.13 * Math.sin(u * 5.1 + seed + v * 3) * Math.cos(w * 4.7 - seed) + 0.1 * Math.sin(u * 11 - w * 9 + v * 10 + seed * 3));
        p[j] = u * k;
        p[j + 1] = v * k * tall;
        p[j + 2] = w * k;
      }
      this.tri(p[0]!, p[1]!, p[2]!, p[3]!, p[4]!, p[5]!, p[6]!, p[7]!, p[8]!);
    }
    const hard = this.n.slice(from * 4, this.k * 4);
    this.round(from, 0, 0, 0);
    const [mid, high] = [this.f[3] + this.f[5] * y, this.f[5] * r * tall];
    for (let q = from; q < this.k; q++) {
      const up = (this.p[q * 3 + 1]! - mid) / high, light = 0.92 + 0.12 * Math.max(-1, Math.min(1, up));
      for (let j = 0; j < 3; j++) {
        this.c[q * 4 + j] = this.c[q * 4 + j]! * light;
        this.n[q * 4 + j] = this.n[q * 4 + j]! * 0.62 + hard[(q - from) * 4 + j]! * 0.38;
      }
    }
    return this;
  }
  /** Half (or, with `half`, a quarter: open towards +z) of a ball lying on y. */
  dome(r: number, color: string, x = 0, y = 0, z = 0, n = 14, rings = 6, half = false): this {
    this.begin(color, x, y, z, PLAIN);
    const span = half ? Math.PI : Math.PI * 2;
    const at = (i: number, j: number) => {
      const a = Math.PI / 2 + (i / n) * span;
      const e = (j / rings) * (Math.PI / 2);
      return [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < rings; j++) {
      const from = this.k;
      this.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      this.round(from, 0, 0, 0);
      // the open half is seen from inside
      if (half) this.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j));
    }
    return this;
  }
  /** Pitched roof standing on y, its ridge along x. */
  roof(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, ry = 0): this {
    this.begin(color, x, y, z, ry ? { ry } : PLAIN);
    const a = w / 2, c = d / 2;
    this.quad([-a, 0, c], [a, 0, c], [a, h, 0], [-a, h, 0]);
    this.quad([a, 0, -c], [-a, 0, -c], [-a, h, 0], [a, h, 0]);
    this.tri(a, 0, c, a, 0, -c, a, h, 0);
    this.tri(-a, 0, -c, -a, 0, c, -a, h, 0);
    return this;
  }
  /** A four-sided roof coming to a point (or to a short ridge when it is not square). */
  hip(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, ry = 0): this {
    this.begin(color, x, y, z, ry ? { ry } : PLAIN);
    const a = w / 2, c = d / 2, r = Math.max(0, a - c), q = Math.max(0, c - a);
    this.quad([-a, 0, c], [a, 0, c], [r, h, q], [-r, h, q]);
    this.quad([a, 0, -c], [-a, 0, -c], [-r, h, -q], [r, h, -q]);
    this.quad([a, 0, c], [a, 0, -c], [r, h, -q], [r, h, q]);
    this.quad([-a, 0, -c], [-a, 0, c], [-r, h, q], [-r, h, -q]);
    return this;
  }
  /** An upright wall ring between two ellipses (a stadium's stand). */
  ring(rx: number, rz: number, ix: number, iz: number, h: number, color: string, x = 0, y = 0, z = 0, n = 28): this {
    this.begin(color, x, y, z, PLAIN);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const p = (ang: number, ex: number, ez: number, yy: number) => [Math.sin(ang) * ex, yy, Math.cos(ang) * ez];
      this.quad(p(a, rx, rz, 0), p(b, rx, rz, 0), p(b, rx, rz, h), p(a, rx, rz, h));
      this.quad(p(b, ix, iz, 0), p(a, ix, iz, 0), p(a, ix, iz, h), p(b, ix, iz, h));
      this.quad(p(a, rx, rz, h), p(b, rx, rz, h), p(b, ix, iz, h), p(a, ix, iz, h));
    }
    return this;
  }
  /** A thin wheel standing upright, seen from the front. */
  wheel(r: number, thick: number, color: string, x = 0, y = 0, z = 0, n = 24): this {
    this.begin(color, x, y, z, PLAIN);
    const p = (i: number, q: number, d: number) => {
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * q, Math.sin(a) * q, d];
    };
    const o = r + thick, u = r - thick;
    for (let i = 0; i < n; i++) {
      this.quad(p(i, u, thick), p(i, o, thick), p(i + 1, o, thick), p(i + 1, u, thick));
      this.quad(p(i, o, -thick), p(i, u, -thick), p(i + 1, u, -thick), p(i + 1, o, -thick));
      this.quad(p(i, o, thick), p(i, o, -thick), p(i + 1, o, -thick), p(i + 1, o, thick));
      this.quad(p(i, u, -thick), p(i, u, thick), p(i + 1, u, thick), p(i + 1, u, -thick));
    }
    return this;
  }
  /** Walls and a flat top over any simple outline (x, z), standing on y. */
  prism(outline: readonly (readonly [number, number])[], h: number, color: string, y = 0, top = color, topOf: Stuff = 0): this {
    let area = 0;
    for (let i = 0; i < outline.length; i++) {
      const [ax, az] = outline[i]!;
      const [bx, bz] = outline[(i + 1) % outline.length]!;
      area += ax * bz - bx * az;
    }
    const p = area > 0 ? [...outline].reverse() : [...outline];
    this.begin(color, 0, y, 0, PLAIN, h > 0.8 ? h / 2 : -1e9);
    for (let i = 0; i < p.length; i++) {
      const [ax, az] = p[i]!;
      const [bx, bz] = p[(i + 1) % p.length]!;
      this.quad([ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az]);
    }
    this.next = topOf;
    this.begin(top, 0, y, 0, PLAIN);
    for (const [a, b, c] of earsOf(p)) this.tri(a[0], h, a[1], b[0], h, b[1], c[0], h, c[1]);
    return this;
  }
  /** 0 round, 1 cypress, 2 light, 3 in blossom, 4 palm. */
  tree(x: number, z: number, s = 1, kind = 0, y = 0): this {
    const leaf = ['#6B9440', '#4B7138', '#8BA855', '#EDB3C6', '#6E9A45'][kind]!;
    if (kind === 4) {
      this.cyl(0.09 * s, 0.16 * s, 2.5 * s, '#A98359', x, y, z, 6);
      for (let i = 0; i < 7; i++) this.at(x, y + 2.5 * s, z, i * 0.9).as(M.leaf).box(0.34 * s, 0.05 * s, 1.25 * s, leaf, 0, -0.16 * s, 0.6 * s, { rx: 0.42 }).up();
      return this;
    }
    this.cyl(0.1 * s, 0.17 * s, 0.9 * s, '#7A5B42', x, y, z, 6);
    if (kind === 1) return this.as(M.leaf).crown(0.5 * s, leaf, x, y + 1.7 * s, z, 1, 2.9, x);
    return this.as(M.leaf).crown(0.98 * s, leaf, x, y + 1.6 * s, z, 1, 0.86, x + z).as(M.leaf).crown(0.6 * s, leaf, x + 0.5 * s, y + 1.25 * s, z + 0.3 * s, 1, 0.85, z);
  }

  solid(): Solid {
    this.close();
    const { starts, kinds } = this;
    // the large pieces first: counted, then filled in
    const cuts = SIZES.map(() => 0);
    const to = (n: number) => (n + 1 < starts.length ? starts[n + 1]! : this.i);
    for (let n = 0; n < starts.length; n++) cuts[kinds[n]!]! += to(n) - starts[n]!;
    let sum = 0;
    const at = cuts.map((c) => (sum += c) - c);
    const index = new Uint32Array(this.i);
    for (let n = 0; n < starts.length; n++) {
      const [from, end, kind] = [starts[n]!, to(n), kinds[n]!];
      for (let q = from, o = at[kind]!; q < end; q++) index[o++] = this.x[q]!;
      at[kind]! += end - from;
    }
    return { position: this.p.slice(0, this.k * 3), normal: this.n.slice(0, this.k * 4), color: this.c.slice(0, this.k * 4), count: this.k, index, cuts: at };
  }
}

type P2 = readonly [number, number];
/** Cuts an outline (seen from above, turning so that its top faces up) into triangles. */
export function earsOf(outline: readonly P2[]): [P2, P2, P2][] {
  const p = [...outline];
  const out: [P2, P2, P2][] = [];
  const cross = (a: P2, b: P2, c: P2) => (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  let guard = p.length * p.length + 8;
  while (p.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length]!;
      const b = p[i]!;
      const c = p[(i + 1) % p.length]!;
      const w = cross(a, b, c);
      if (w < 1e-9) {
        if (Math.abs(w) > 1e-9) continue;
        p.splice(i, 1);
        cut = true;
        break;
      }
      if (p.some((q) => q !== a && q !== b && q !== c && cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0)) continue;
      out.push([a, b, c]);
      p.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (p.length === 3) out.push([p[0]!, p[1]!, p[2]!]);
  return out;
}
