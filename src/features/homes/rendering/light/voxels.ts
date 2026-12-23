/**
 * The home as small cubes: what the light of the sky, the sun and the lamps bounces off (`light/gi.ts` sends rays through them on the graphics card).
 * One RGBA cube each: air carries its room number, everything solid its kind and colour. Pure numbers.
 */
import { finishOf, PIECES } from '../../engine/catalog.ts';
import { footprint } from '../../engine/edit.ts';
import { albedoOf } from '../../engine/finishes.ts';
import { areaOf, boundsOf, dist, grow } from '../../engine/geom.ts';
import { openingOf } from '../../engine/openings.ts';
import type { Plan } from '../../engine/plan.ts';
import { flightOf } from '../../engine/stairs.ts';
import { elevation, SLAB, type Finish, type HomeDoc, type Pt } from '../../engine/types.ts';
import { finish, type Steps } from '../../geometry/steps.ts';

export const AIR = 0;
/** Walls, floors, ceilings: their colour is that of the room one looks from. */
export const SHELL = 80;
/** Furniture and garden walls: their own colour. */
export const THING = 160;
/** Lets light through. */
export const PANE = 240;

export interface Voxels {
  nx: number;
  ny: number;
  nz: number;
  cell: number;
  /** Lower corner. */
  x0: number;
  y0: number;
  z0: number;
  /** The layers side by side in one picture. */
  cols: number;
  width: number;
  height: number;
  data: Uint8Array;
}

const MARGIN = 2.5;
const MAX_CELLS = 620_000;

const at = (v: Voxels, x: number, y: number, z: number): number => ((Math.floor(y / v.cols) * v.nz + z) * v.width + (y % v.cols) * v.nx + x) * 4;
export const voxelAt = (v: Voxels, x: number, y: number, z: number): number => at(v, x, y, z);

export const voxelize = (doc: HomeDoc, plans: readonly Plan[], isOpen: (id: string) => boolean): Voxels => finish(voxelSteps(doc, plans, isOpen));

/** `isOpen`: doors and windows that stand open. */
export function* voxelSteps(doc: HomeDoc, plans: readonly Plan[], isOpen: (id: string) => boolean): Steps<Voxels> {
  const outline = plans.flatMap((p) => p.outlines.flat());
  const b = outline.length ? boundsOf(outline) : { x0: -4, x1: 4, z0: -4, z1: 4 };
  const top = elevation(doc, doc.levels.length - 1) + doc.levels[doc.levels.length - 1]! + SLAB + (doc.roofs.length ? 3 : 0.8);
  let cell = 0.25;
  const size = () => [Math.ceil((b.x1 - b.x0 + 2 * MARGIN) / cell), Math.ceil(top / cell) + 1, Math.ceil((b.z1 - b.z0 + 2 * MARGIN) / cell)] as const;
  while (size().reduce((s, n) => s * n, 1) > MAX_CELLS || size()[0] > 250 || size()[2] > 250) cell += 0.05;
  const [nx, ny, nz] = size();
  const cols = Math.max(1, Math.min(ny, Math.floor(1024 / nx)));
  const v: Voxels = { nx, ny, nz, cell, x0: b.x0 - MARGIN, y0: -cell, z0: b.z0 - MARGIN, cols, width: cols * nx, height: Math.ceil(ny / cols) * nz, data: new Uint8Array(cols * nx * Math.ceil(ny / cols) * nz * 4) };
  const d = v.data;
  // four bytes at once: a whole row of cubes is written in one go
  const words = new Uint32Array(d.buffer);
  const pack = (r: number, g: number, bl: number, a: number) => ((a << 24) | (bl << 16) | (g << 8) | r) >>> 0;
  const shell = pack(0, 0, 0, SHELL);
  const ix = (x: number) => Math.floor((x - v.x0) / cell);
  const iy = (y: number) => Math.floor((y - v.y0) / cell);
  const iz = (z: number) => Math.floor((z - v.z0) / cell);
  const cx = (i: number) => v.x0 + (i + 0.5) * cell;
  const cz = (i: number) => v.z0 + (i + 0.5) * cell;
  const row = (y: number, z: number) => (Math.floor(y / cols) * nz + z) * v.width + (y % cols) * nx;
  /** The runs of cubes (x from .. to, at one z) whose middles lie in an outline. */
  const over = (poly: readonly Pt[], fn: (from: number, to: number, z: number) => void) => {
    const r = boundsOf(poly);
    const n = poly.length;
    const cross: number[] = [];
    for (let z = Math.max(0, iz(r.z0)); z <= Math.min(nz - 1, iz(r.z1)); z++) {
      const pz = cz(z);
      cross.length = 0;
      for (let k = 0, q = n - 1; k < n; q = k++) {
        const a = poly[k]!;
        const c = poly[q]!;
        if (a[1] > pz !== c[1] > pz) cross.push(((c[0] - a[0]) * (pz - a[1])) / (c[1] - a[1]) + a[0]);
      }
      if (cross.length > 2) cross.sort((a, c) => a - c);
      else if (cross.length === 2 && cross[0]! > cross[1]!) cross.reverse();
      for (let k = 0; k + 1 < cross.length; k += 2) {
        const from = Math.max(0, Math.ceil((cross[k]! - v.x0) / cell - 0.5));
        const to = Math.min(nx - 1, Math.ceil((cross[k + 1]! - v.x0) / cell - 0.5) - 1);
        if (to >= from) fn(from, to, z);
      }
    }
  };
  /** Fills a layer over an outline, but for the cubes over the holes. */
  const layer = (poly: readonly Pt[], y: number, w: number, holes: readonly { x0: number; x1: number; z0: number; z1: number }[] = []) => {
    if (y < 0 || y >= ny) return;
    over(poly, (from, to, z) => {
      const at0 = row(y, z);
      if (!holes.length) return void words.fill(w, at0 + from, at0 + to + 1);
      for (let x = from; x <= to; x++) if (!holes.some((r) => cx(x) > r.x0 && cx(x) < r.x1 && cz(z) > r.z0 && cz(z) < r.z1)) words[at0 + x] = w;
    });
  };

  for (let z = 0; z < nz; z++) words.fill(shell, row(0, z), row(0, z) + nx);

  doc.levels.forEach((h, l) => {
    const elev = elevation(doc, l);
    const y0 = Math.max(0, iy(elev + 0.01));
    const y1 = Math.min(ny, iy(elev + h + SLAB / 2));
    for (const r of plans[l]!.rooms) over(r.poly, (from, to, z) => {
      for (let y = y0; y < y1; y++) words.fill(pack(r.no, 0, 0, AIR), row(y, z) + from, row(y, z) + to + 1);
    });
  });
  doc.levels.forEach((h, l) => {
    const elev = elevation(doc, l);
    const holes = doc.stairs.filter((s) => s.l === l).map((s) => flightOf(s, doc).well);
    for (const o of plans[l]!.outlines) layer(grow(o, cell * 0.5), iy(elev + h + SLAB / 2), shell, holes);
    if (l > 0) {
      const below = doc.stairs.filter((s) => s.l === l - 1).map((s) => flightOf(s, doc).well);
      for (const p of [...plans[l]!.outlines, ...doc.areas.filter((a) => a.l === l).map((a) => a.pts)]) layer(p, iy(elev - SLAB / 2), shell, below);
    } else for (const p of plans[l]!.outlines) for (let k = 1; k <= iy(elev - 0.01); k++) layer(p, k, shell);
  });
  yield;
  for (const r of doc.roofs) {
    const y = elevation(doc, r.l) + doc.levels[r.l]! + SLAB;
    const w = r.w / 2 + r.o;
    const t = r.d / 2 + r.o;
    const k = Math.tan((r.p * Math.PI) / 180);
    over([[r.x - w, r.z - t], [r.x + w, r.z - t], [r.x + w, r.z + t], [r.x - w, r.z + t]], (from, to, z) => {
      for (let x = from; x <= to; x++) {
        const across = r.r === 1 ? Math.abs(cx(x) - r.x) : Math.abs(cz(z) - r.z);
        const rise = Math.max(0, (r.r === 1 ? r.w : r.d) / 2 - across) * k;
        for (let q = Math.max(0, iy(y)); q <= Math.min(ny - 1, iy(y + rise)); q++) words[row(q, z) + x] = shell;
      }
    });
  }

  /** Marks the cubes along a wall so that no ray slips through a corner. */
  const line = (a: Pt, c: Pt, from: number, to: number, y0: number, y1: number, r: number, g: number, bl: number, k: number) => {
    const L = dist(a[0], a[1], c[0], c[1]);
    if (L < 1e-3 || to - from < 1e-3) return;
    const ux = (c[0] - a[0]) / L;
    const uz = (c[1] - a[1]) / L;
    const word = pack(r, g, bl, k);
    const half = (cell / 2) * (Math.abs(ux) + Math.abs(uz)) + 1e-4;
    const low = Math.max(0, iy(y0 + cell / 2));
    const high = Math.min(ny - 1, iy(y1 - cell / 2));
    const p0: Pt = [a[0] + ux * from, a[1] + uz * from];
    const p1: Pt = [a[0] + ux * to, a[1] + uz * to];
    for (let z = Math.max(0, iz(Math.min(p0[1], p1[1]) - cell)); z <= Math.min(nz - 1, iz(Math.max(p0[1], p1[1]) + cell)); z++) {
      for (let x = Math.max(0, ix(Math.min(p0[0], p1[0]) - cell)); x <= Math.min(nx - 1, ix(Math.max(p0[0], p1[0]) + cell)); x++) {
        const s = (cx(x) - a[0]) * ux + (cz(z) - a[1]) * uz;
        const o = (cz(z) - a[1]) * ux - (cx(x) - a[0]) * uz;
        if (o < -half || o >= half || s < from - cell / 2 || s >= to + cell / 2) continue;
        for (let y = low; y <= high; y++) words[row(y, z) + x] = word;
      }
    }
  };
  const own = (f: Finish): [number, number, number] => albedoOf(f).map((c) => Math.round(255 * Math.sqrt(Math.min(1, c)))) as [number, number, number];

  for (const p of plans) {
    yield;
    const elev = elevation(doc, p.level);
    const holes: (() => void)[] = [];
    p.sides.forEach((s, i) => {
      if (i > s.twin) return;
      const t = p.sides[s.twin]!;
      const w = s.wall;
      const a: Pt = [w.ax, w.az];
      const c: Pt = [w.bx, w.bz];
      const lo = Math.min(s.s0, s.s1, t.s0, t.s1);
      const hi = Math.max(s.s0, s.s1, t.s0, t.s1);
      const h = w.h || doc.levels[p.level]!;
      line(a, c, lo, hi, elev - cell / 2, elev + h + cell / 2, 0, 0, 0, w.k === 'glass' ? PANE : SHELL);
      const room = Math.max(s.room, t.room);
      const no = room < 0 ? 0 : p.rooms[room]!.no;
      for (const o of p.openings.get(w.id) ?? []) {
        if (o.at < lo || o.at > hi) continue;
        const d2 = openingOf(o);
        const clear = isOpen(o.id) || d2.fill === 'none';
        const kind = clear ? AIR : d2.fill === 'glass' ? PANE : SHELL;
        if (kind !== SHELL) holes.push(() => line(a, c, o.at - o.sw / 2 + cell / 2, o.at + o.sw / 2 - cell / 2, elev + o.y - (o.y ? 0 : cell / 2), elev + o.y + o.sh, no, 0, 0, kind));
      }
    });
    for (const f of holes) f();
  }
  yield;
  for (const w of doc.walls) {
    if (w.k === 'wall' || w.k === 'glass' || w.k === 'rail') continue;
    const e = elevation(doc, w.l);
    line([w.ax, w.az], [w.bx, w.bz], 0, dist(w.ax, w.az, w.bx, w.bz), w.l === 0 ? 0 : e, (w.l === 0 ? 0 : e) + (w.h || 1.2), ...own(w.fa), THING);
  }
  for (const [n, i] of doc.items.entries()) {
    if (n % 40 === 39) yield;
    const p = PIECES[i.k]!;
    if (p.step || p.walk || p.place === 'ceiling' || p.place === 'wall') continue;
    const f = footprint(i);
    const h = (p.max[1] - p.min[1]) * i.s;
    if (Math.abs(areaOf(f)) < 0.12 || h < 0.2) continue;
    const e = elevation(doc, i.l) + i.y + p.min[1] * i.s;
    const slot = Object.keys(p.slots)[0]!;
    const c = p.pics ? (p.cat === 'garden' ? ([90, 110, 60] as const) : ([150, 135, 115] as const)) : own(finishOf(i, slot));
    const tree = p.cat === 'garden' && h > 2;
    const w = pack(c[0], c[1], c[2], THING);
    const low = Math.max(1, iy(e + (tree ? h * 0.35 : 0) + cell / 2));
    const high = Math.min(ny - 1, iy(e + h - cell / 2));
    over(tree ? shrink(f, 0.6) : f, (from, to, z) => {
      for (let y = low; y <= high; y++) for (let q = row(y, z) + from; q <= row(y, z) + to; q++) if (words[q]! >>> 24 === AIR) words[q] = w;
    });
  }
  return v;
}

const shrink = (f: readonly Pt[], k: number): Pt[] => {
  const mx = f.reduce((s, p) => s + p[0], 0) / f.length;
  const mz = f.reduce((s, p) => s + p[1], 0) / f.length;
  return f.map((p) => [mx + (p[0] - mx) * k, mz + (p[1] - mz) * k]);
};
