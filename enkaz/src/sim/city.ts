/**
 * The city: a grid of cells of 8 x 6.4 x 8 metres. Buildings are made of whole cells ("chunks"), so every one of them can be torn out,
 * and whatever loses its support comes down (`unsupported`).
 */
import { type V3, Rng, clamp, v3 } from './math.ts';

export const CELL = 8, FLOOR = 6.4, GRID = 53, LEVELS = 24;
export const HALF = (GRID * CELL) / 2;
/** Rail line: runs along z above the street in column 21. */
export const RAIL_X = (21 - 26) * CELL, RAIL_Y = 10.5;

export type Building = { id: number; i: number; k: number; w: number; d: number; levels: number; style: number; tint: number; chunks: number[]; alive: number; dirty: boolean };
export type Prop = { id: number; kind: 'car' | 'lamp' | 'rail'; variant: number; p: V3; yaw: number; tint: number; alive: boolean };
export type Sign = { chunk: number; p: V3; yaw: number; w: number; h: number; art: number; color: number };
export type Landmark = { id: 'crane' | 'clock' | 'train'; p: V3; alive: boolean };
export type RayHit = { p: V3; chunk: number; dist: number; n: V3 };

export const cellX = (i: number): number => (i - 26) * CELL;
export const toCell = (x: number): number => Math.floor(x / CELL + 26.5);
export const isStreet = (i: number): boolean => i % 10 < 3;

export class City {
  readonly seed: number;
  readonly grid = new Int32Array(GRID * GRID * LEVELS).fill(-1);
  /** Per chunk: cell, level, building; `alive` 1 while it stands in the grid. */
  readonly ci: number[] = []; readonly ck: number[] = []; readonly cl: number[] = []; readonly cb: number[] = [];
  readonly alive: number[] = [];
  readonly buildings: Building[] = [];
  readonly props: Prop[] = [];
  readonly signs: Sign[] = [];
  readonly landmarks: Landmark[] = [];
  readonly site = { x: cellX(36), z: cellX(16) };

  constructor(seed = 11) {
    this.seed = seed; const r = new Rng(seed);
    for (let bz = 0; bz < 5; bz++) for (let bx = 0; bx < 5; bx++) {
      const i = 3 + bx * 10, k = 3 + bz * 10; const middle = Math.hypot(bx - 2, bz - 2);
      if (bx === 2 && bz === 2) continue; // the square with the clock tower
      if (bx === 3 && bz === 1) { this.build(i + 1, k + 2, 4, 4, 9, 5, r); continue; } // the building site with the crane
      const tall = (): number => clamp(Math.round(r.range(6, 13) + (2.6 - middle) * 2.4), 5, 20);
      const style = (): number => r.pick([0, 0, 1, 2, 2, 3, 4]);
      const plan = r.int(0, 3);
      if (plan === 0) for (const [a, b] of [[0, 0], [4, 0], [0, 4], [4, 4]] as const) this.build(i + a, k + b, 3, 3, tall(), style(), r);
      else if (plan === 1) { this.build(i, k, 7, 3, Math.min(tall(), 12), style(), r); this.build(i, k + 4, 3, 3, tall(), style(), r); this.build(i + 4, k + 4, 3, 3, tall(), style(), r); }
      else if (plan === 2) { this.build(i + 1, k + 1, 5, 5, tall() + 3, r.pick([2, 3, 4]), r); }
      else { this.build(i, k, 3, 7, Math.min(tall(), 13), style(), r); this.build(i + 4, k, 3, 3, tall(), style(), r); this.build(i + 4, k + 4, 3, 3, tall(), style(), r); }
    }
    this.landmarks.push({ id: 'crane', p: v3(this.site.x + 24, 0, this.site.z + 8), alive: true }, { id: 'clock', p: v3(0, 0, 0), alive: true }, { id: 'train', p: v3(RAIL_X, RAIL_Y, 90), alive: true });
    this.furnish(r);
  }

  private build(i: number, k: number, w: number, d: number, levels: number, style: number, r: Rng): void {
    const b: Building = { id: this.buildings.length, i, k, w, d, levels: Math.min(levels, LEVELS - 1), style, tint: r.next(), chunks: [], alive: 0, dirty: false };
    const cut = w >= 5 && d >= 5 ? Math.round(b.levels * 0.62) : 99;
    for (let l = 0; l < b.levels; l++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      if (l >= cut && (x === 0 || z === 0 || x === w - 1 || z === d - 1)) continue;
      const c = this.ci.length; this.ci.push(i + x); this.ck.push(k + z); this.cl.push(l); this.cb.push(b.id); this.alive.push(1);
      this.grid[this.at(i + x, k + z, l)] = c; b.chunks.push(c);
    }
    b.alive = b.chunks.length; this.buildings.push(b);
  }

  private furnish(r: Rng): void {
    const lane = [cellX(0) - 5.4 + CELL, cellX(0) + 5.4 + CELL];
    for (let s = 0; s < 6; s++) {
      const c = cellX(s * 10 + 1);
      for (let t = -HALF + 10; t < HALF - 10; t += 12.5) {
        const cell = toCell(t); const crossing = isStreet(cell);
        if (!crossing) {
          for (const side of [-1, 1]) {
            if (r.next() < 0.42) this.props.push({ id: this.props.length, kind: 'car', variant: r.int(0, 2), p: v3(c + side * r.range(6.3, 7), 0, t + r.range(-1.5, 1.5)), yaw: (side > 0 ? 0 : Math.PI) + r.range(-0.06, 0.06), tint: r.next(), alive: true });
            if (r.next() < 0.42) this.props.push({ id: this.props.length, kind: 'car', variant: r.int(0, 2), p: v3(t + r.range(-1.5, 1.5), 0, c + side * r.range(6.3, 7)), yaw: (side > 0 ? -1 : 1) * Math.PI / 2 + r.range(-0.06, 0.06), tint: r.next(), alive: true });
          }
          if (Math.round(t / 12.5) % 2 === 0) for (const side of [-1, 1]) {
            this.props.push({ id: this.props.length, kind: 'lamp', variant: 0, p: v3(c + side * 10.6, 0, t), yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, tint: 0, alive: true });
            this.props.push({ id: this.props.length, kind: 'lamp', variant: 0, p: v3(t, 0, c + side * 10.6), yaw: side > 0 ? Math.PI : 0, tint: 0, alive: true });
          }
        }
      }
    }
    void lane;
    for (let t = -HALF + 8; t < HALF; t += 16) this.props.push({ id: this.props.length, kind: 'rail', variant: 0, p: v3(RAIL_X, 0, t), yaw: 0, tint: 0, alive: true });
    // neon signs: upright ones on the corners, wide ones over the streets
    for (const b of this.buildings) {
      if (b.style === 5) continue;
      const n = r.int(1, 3);
      for (let q = 0; q < n; q++) {
        const face = r.int(0, 3); const up = r.next() < 0.6; const l = r.int(1, Math.max(1, Math.min(b.levels - 2, up ? 6 : b.levels - 2)));
        const along = r.int(0, (face % 2 ? b.d : b.w) - 1);
        const i = face === 1 ? b.i + b.w - 1 : face === 3 ? b.i : b.i + along, k = face === 0 ? b.k + b.d - 1 : face === 2 ? b.k : b.k + along;
        const chunk = this.grid[this.at(i, k, l)] ?? -1; if (chunk < 0) continue;
        const yaw = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face] as number; const out = CELL / 2 + (up ? 1.9 : 0.35);
        this.signs.push({ chunk, p: v3(cellX(i) + Math.sin(yaw) * out, (l + 0.5) * FLOOR, cellX(k) + Math.cos(yaw) * out), yaw: up ? yaw + Math.PI / 2 : yaw, w: up ? 3 : 7.4, h: up ? 11 : 3.4, art: r.int(0, 7), color: r.int(0, 5) });
      }
    }
  }

  at(i: number, k: number, l: number): number { return (l * GRID + k) * GRID + i; }
  chunkAt(i: number, k: number, l: number): number { return i < 0 || k < 0 || l < 0 || i >= GRID || k >= GRID || l >= LEVELS ? -1 : (this.grid[(l * GRID + k) * GRID + i] as number); }
  chunkAtPoint(p: V3): number { return this.chunkAt(toCell(p.x), toCell(p.z), Math.floor(p.y / FLOOR)); }
  centre(c: number): V3 { return v3(cellX(this.ci[c] as number), ((this.cl[c] as number) + 0.5) * FLOOR, cellX(this.ck[c] as number)); }
  style(c: number): number { return (this.buildings[this.cb[c] as number] as Building).style; }

  /** Which of the six sides are open: +x, -x, +z, -z, top, bottom as bits. */
  open(c: number): number {
    const i = this.ci[c] as number, k = this.ck[c] as number, l = this.cl[c] as number;
    return (this.chunkAt(i + 1, k, l) < 0 ? 1 : 0) | (this.chunkAt(i - 1, k, l) < 0 ? 2 : 0) | (this.chunkAt(i, k + 1, l) < 0 ? 4 : 0) | (this.chunkAt(i, k - 1, l) < 0 ? 8 : 0) | (this.chunkAt(i, k, l + 1) < 0 ? 16 : 0) | (l > 0 && this.chunkAt(i, k, l - 1) < 0 ? 32 : 0);
  }

  /** Takes a chunk out of the grid. */
  remove(c: number): boolean {
    if (!this.alive[c]) return false;
    this.alive[c] = 0; this.grid[this.at(this.ci[c] as number, this.ck[c] as number, this.cl[c] as number)] = -1;
    const b = this.buildings[this.cb[c] as number] as Building; b.alive--; b.dirty = true; return true;
  }

  /** Chunks of a building that nothing carries any more. A slab may hang out two cells from the last one that stands on something. */
  unsupported(b: Building): number[] {
    b.dirty = false;
    const reach = new Map<number, number>(); let edge: number[] = [];
    for (const c of b.chunks) if (this.alive[c] && this.cl[c] === 0) { reach.set(c, 0); edge.push(c); }
    while (edge.length) {
      const next: number[] = [];
      for (const c of edge) {
        const i = this.ci[c] as number, k = this.ck[c] as number, l = this.cl[c] as number, o = reach.get(c) as number;
        const visit = (n: number, cost: number): void => { if (n >= 0 && this.cb[n] === b.id && cost <= 2 && (reach.get(n) ?? 9) > cost) { reach.set(n, cost); next.push(n); } };
        visit(this.chunkAt(i, k, l + 1), o); visit(this.chunkAt(i + 1, k, l), o + 1); visit(this.chunkAt(i - 1, k, l), o + 1); visit(this.chunkAt(i, k + 1, l), o + 1); visit(this.chunkAt(i, k - 1, l), o + 1); visit(this.chunkAt(i, k, l - 1), o + 1);
      }
      edge = next;
    }
    return b.chunks.filter((c) => this.alive[c] && !reach.has(c));
  }

  /** First chunk that a ray meets (walks the grid cell by cell). */
  ray(o: V3, d: V3, max: number): RayHit | null {
    let i = toCell(o.x), k = toCell(o.z), l = Math.floor(o.y / FLOOR);
    const si = d.x > 0 ? 1 : -1, sk = d.z > 0 ? 1 : -1, sl = d.y > 0 ? 1 : -1;
    const dx = Math.abs(d.x) > 1e-7 ? CELL / Math.abs(d.x) : 1e9, dz = Math.abs(d.z) > 1e-7 ? CELL / Math.abs(d.z) : 1e9, dy = Math.abs(d.y) > 1e-7 ? FLOOR / Math.abs(d.y) : 1e9;
    let tx = Math.abs(d.x) > 1e-7 ? (cellX(i) + (si * CELL) / 2 - o.x) / d.x : 1e9, tz = Math.abs(d.z) > 1e-7 ? (cellX(k) + (sk * CELL) / 2 - o.z) / d.z : 1e9;
    let ty = Math.abs(d.y) > 1e-7 ? ((d.y > 0 ? l + 1 : l) * FLOOR - o.y) / d.y : 1e9;
    let t = 0; const n = v3();
    for (let s = 0; s < 160; s++) {
      const c = this.chunkAt(i, k, l);
      if (c >= 0 && t > 0) return { p: v3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t), chunk: c, dist: t, n };
      n.x = n.y = n.z = 0;
      if (tx < ty && tx < tz) { t = tx; tx += dx; i += si; n.x = -si; } else if (ty < tz) { t = ty; ty += dy; l += sl; n.y = -sl; } else { t = tz; tz += dz; k += sk; n.z = -sk; }
      if (t > max || (l < 0 && sl < 0) || (l >= LEVELS && sl > 0)) return null;
    }
    return null;
  }
  /** Is the way between two points free of buildings? */
  clear(a: V3, b: V3, slack = 0.5): boolean {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z); if (l < 0.01) return true;
    const h = this.ray(a, v3(x / l, y / l, z / l), l - slack); return h === null;
  }
  /** Height of whatever lies under a point (0 = the street). */
  below(p: V3): number {
    const i = toCell(p.x), k = toCell(p.z);
    for (let l = Math.min(LEVELS - 1, Math.floor((p.y + 0.6) / FLOOR)); l >= 0; l--) if (this.chunkAt(i, k, l) >= 0 && (l + 1) * FLOOR <= p.y + 1.4) return (l + 1) * FLOOR;
    return 0;
  }
  /** All standing chunks whose centre is within r of p. */
  near(p: V3, r: number): number[] {
    const out: number[] = []; const i0 = toCell(p.x - r), i1 = toCell(p.x + r), k0 = toCell(p.z - r), k1 = toCell(p.z + r), l0 = Math.max(0, Math.floor((p.y - r) / FLOOR)), l1 = Math.min(LEVELS - 1, Math.floor((p.y + r) / FLOOR));
    for (let l = l0; l <= l1; l++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const c = this.chunkAt(i, k, l); if (c < 0) continue;
      const x = cellX(i) - p.x, y = (l + 0.5) * FLOOR - p.y, z = cellX(k) - p.z; if (x * x + y * y + z * z <= r * r) out.push(c);
    }
    return out;
  }
}
