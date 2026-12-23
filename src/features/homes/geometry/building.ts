/** Turns a home into the meshes of its building: walls, doors, floors, ceilings, slabs, stairs, roofs, terraces, pools, the plot. Pure numbers; no graphics card. */
import { boundsOf, grow, inside, onSegment, type Rect } from '../engine/geom.ts';
import { plansOf, type Plan } from '../engine/plan.ts';
import { flightOf } from '../engine/stairs.ts';
import { elevation, SLAB, type Area, type Finish, type HomeDoc, type Pt, type Roof, type Wall } from '../engine/types.ts';
import { bar, MaterialRows, MeshBuilder, type MeshData, type V3 } from './mesh.ts';
import { band, flat } from './polygon.ts';
import { finish, type Steps } from './steps.ts';
import { buildOpenings, buildOutdoorWalls, buildWalls, railing, TRIM, type Leaf, type WallJob } from './walls.ts';

/** Parts that are shown and hidden together. */
export type ChunkKind = 'inside' | 'cover' | 'roof' | 'glass' | 'ground' | 'water';
export interface Chunk {
  kind: ChunkKind;
  level: number;
  mesh: MeshData;
}

/** How a wall is cut down so that one can look into the house. */
export interface CutWall {
  id: string;
  level: number;
  elev: number;
  height: number;
  /** Points out of the house (exterior walls); null between two rooms. */
  out: Pt | null;
  /** Its direction. */
  dir: Pt;
  mid: Pt;
}

export interface Building {
  chunks: Chunk[];
  finishes: Finish[];
  /** Entry n belongs to cut number n + 1. */
  cuts: CutWall[];
  leaves: Leaf[];
  plans: Plan[];
}

const rectPoly = (r: Rect): Pt[] => [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];

/** So many finishes a memory may collect (tried colours stay in it) before it begins afresh. */
const MOST_ROWS = 240;

/**
 * What `buildHome` keeps between two calls: a level whose walls, doors, floors and neighbours are the same is not built again but handed out once more, the same
 * `Chunk` objects. Finishes keep their row for as long.
 */
export class BuildMemory {
  rows = new MaterialRows();
  readonly parts = new Map<string, { deps: readonly unknown[]; chunks: Chunk[]; leaves: Leaf[] }>();
}

export const buildHome = (doc: HomeDoc, plans: Plan[] = plansOf(doc), memory = new BuildMemory()): Building => finish(buildSteps(doc, plans, memory));

/** `buildHome` in steps of a few milliseconds. */
export function* buildSteps(doc: HomeDoc, plans: Plan[], memory: BuildMemory): Steps<Building> {
  if (memory.rows.list.length > MOST_ROWS) {
    memory.rows = new MaterialRows();
    memory.parts.clear();
  }
  const rows = memory.rows;
  const chunks: Chunk[] = [];
  const cuts: CutWall[] = [];
  const cutNo = new Map<string, number>();
  const all: Leaf[] = [];
  type Add = (kind: ChunkKind, level: number, b: MeshBuilder) => void;
  /** One part of the house: built, or as it was when nothing it is made from has changed. */
  function* part(key: string, deps: readonly unknown[], make: (add: Add, leaves: Leaf[]) => Steps<void>): Steps<void> {
    let had = memory.parts.get(key);
    if (!had || had.deps.length !== deps.length || had.deps.some((d, i) => d !== deps[i])) {
      const mine: Chunk[] = [];
      const leaves = [...all];
      yield* make((kind, level, b) => {
        if (!b.empty) mine.push({ kind, level, mesh: b.build() });
      }, leaves);
      had = { deps, chunks: mine, leaves: leaves.slice(all.length) };
      memory.parts.set(key, had);
    }
    chunks.push(...had.chunks);
    all.push(...had.leaves);
  }
  /** Everything of one storey that its shape and colours come from. */
  const storey = (l: number): unknown[] => {
    const walls = doc.walls.filter((w) => w.l === l);
    const ids = new Set(walls.map((w) => w.id));
    return [l, doc.levels[l], plans[l]?.rooms[0]?.no, cutNo.get(walls.find((w) => cutNo.has(w.id))?.id ?? ''), ...walls, ...doc.openings.filter((o) => ids.has(o.w)), ...doc.rooms.filter((r) => r.l === l), ...doc.areas.filter((a) => a.l === l)];
  };
  for (const p of plans) {
    for (const s of p.sides) {
      const w = s.wall;
      if (cutNo.has(w.id)) continue;
      const ones = p.sides.filter((q) => q.wall === w);
      const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
      const outer = ones.find((q) => q.room < 0);
      const both = ones.every((q) => q.room < 0);
      const sign = outer?.a ? 1 : -1;
      cuts.push({
        id: w.id, level: p.level, elev: elevation(doc, p.level), height: w.h || doc.levels[p.level]!,
        out: outer && !both ? [(-(w.bz - w.az) / L) * sign, ((w.bx - w.ax) / L) * sign] : null,
        dir: [(w.bx - w.ax) / L, (w.bz - w.az) / L], mid: [(w.ax + w.bx) / 2, (w.az + w.bz) / 2],
      });
      cutNo.set(w.id, cuts.length);
    }
  }
  const edge = rows.row(doc.shell.edge);
  const topRow = rows.row(doc.shell.top);
  const flights = doc.stairs.map((s) => ({ s, f: flightOf(s, doc) }));

  const same = [doc.base, doc.levels.length, doc.shell, ...doc.stairs, ...doc.roofs];
  for (const [l, height] of doc.levels.entries()) yield* part(`level${l}`, [all.length, ...same, ...doc.levels.slice(0, l + 1), ...storey(l), '|', ...storey(l + 1)], function* (add, leaves) {
    const plan = plans[l]!;
    const elev = elevation(doc, l);
    const solid = new MeshBuilder();
    const glass = new MeshBuilder();
    const roomNo = (i: number) => (i < 0 ? 0 : plan.rooms[i]!.no);
    const job: WallJob = { solid, glass, rows, elev, height, cutOf: (w: Wall) => cutNo.get(w.id) ?? 0, roomNo };
    yield* buildWalls(plan, job);
    yield;
    yield* buildOpenings(doc, plan, job, leaves);
    if (l > 0) buildOutdoorWalls(doc, l, job);

    const below = flights.filter(({ s }) => s.l === l - 1).map(({ f }) => rectPoly(f.well));
    const over = flights.filter(({ s }) => s.l === l).map(({ f }) => rectPoly(f.well));
    for (const r of plan.rooms) {
      const floor = r.info?.floor ?? { s: 'concrete', c: '#ffffff' };
      const ceil = r.info?.ceil ?? TRIM;
      const b = boundsOf(r.poly);
      const along = b.x1 - b.x0 > b.z1 - b.z0;
      flat(solid, r.poly, [...r.holes, ...below], elev + 0.004, true, { mat: rows.row(floor), room: r.no }, 0.5, along);
      // the same floor once more just below, in as few triangles as possible: a hair between two small ones shows it and not the dark ground
      if (l === 0) flat(solid, r.poly, r.holes, elev - 0.006, true, { mat: rows.row(floor), room: r.no }, 60, along);
      flat(solid, r.poly, [...r.holes, ...over], elev + height - 0.002, false, { mat: rows.row(ceil), room: r.no }, 0.6);
      yield;
    }
    // thresholds: the floor runs on under doors
    for (const s of plan.sides) {
      if (!s.a) continue;
      const w = s.wall;
      const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
      for (const o of plan.openings.get(w.id) ?? []) {
        if (o.y > 0 || o.at < Math.min(s.s0, s.s1) || o.at > Math.max(s.s0, s.s1)) continue;
        const twin = plan.sides[s.twin]!;
        const host = s.room >= 0 ? plan.rooms[s.room]! : twin.room >= 0 ? plan.rooms[twin.room]! : null;
        const at = (u: number, k: number): Pt => [w.ax + ((w.bx - w.ax) * u) / L - (((w.bz - w.az) / L) * w.t * k) / 2, w.az + ((w.bz - w.az) * u) / L + (((w.bx - w.ax) / L) * w.t * k) / 2];
        const a = o.at - o.sw / 2;
        const c = o.at + o.sw / 2;
        const p = [at(a, 1), at(c, 1), at(c, -1), at(a, -1)];
        solid.quad(...(p.map((q): V3 => [q[0], elev + 0.003, q[1]]) as [V3, V3, V3, V3]), [0, 1, 0], { mat: rows.row(host?.info?.floor ?? { s: 'concrete', c: '#ffffff' }), room: host?.no ?? 0 });
      }
    }
    for (const { s, f } of flights) if (s.l === l) stairs(job, s.k, s.f, s.rail, f, elev, roomNo(plan.rooms.findIndex((r) => inside(r.poly, f.foot[0] - f.dir[0] * 0.2, f.foot[1] - f.dir[1] * 0.2))), l + 1 < plans.length ? plans[l + 1]! : null);
    if (l > 0) for (const a of doc.areas) if (a.l === l) balcony(job, a, plan, elev);
    yield;
    add('inside', l, solid);
    add('glass', l, glass);
    yield;

    // the slab above this level: floor of the next one, or a flat roof
    const cover = new MeshBuilder();
    const up = plans[l + 1];
    const top = elev + height + SLAB;
    const holes = over;
    for (const o of plan.outlines) {
      const bare = !up || up.outlines.length === 0;
      const p = bare && doc.shell.over > 0 ? grow(o, doc.shell.over) : o;
      flat(cover, p, holes, top, true, { mat: topRow, room: 0 }, 1);
      if (bare && doc.shell.over > 0) flat(cover, p, [o], elev + height, false, { mat: edge, room: 0 }, 0.8);
      const pitched = doc.roofs.some((r) => r.l === l && r.x > boundsOf(o).x0 && r.x < boundsOf(o).x1);
      const rim = bare && !pitched ? doc.shell.rim : 0;
      band(cover, p, elev + height, top + rim, { mat: edge, room: 0 });
      if (rim > 0.01) {
        const q = grow(p, -0.16);
        band(cover, q, top, top + rim, { mat: edge, room: 0 }, false);
        ring(cover, p, q, top + rim, { mat: edge, room: 0 });
      }
    }
    // parts of the next level that stand out over the garden
    if (up) for (const o of up.outlines) {
      if (plan.outlines.some((q) => o.every((c) => near(q, c)))) continue;
      const under = new MeshBuilder();
      flat(under, o, plan.outlines, elev + height, false, { mat: edge, room: 0 }, 0.6);
      band(under, o, elev + height, top, { mat: edge, room: 0 });
      add('inside', l + 1, under);
    }
    add('cover', l, cover);

    const roof = new MeshBuilder();
    for (const r of doc.roofs) if (r.l === l) pitchedRoof(roof, rows, r, top, doc.shell.edge);
    add('roof', l, roof);
    yield;
  });

  // the lawn is the largest thing of all and no wall changes it
  yield* part('lawn', [doc.plot, ...doc.areas.filter((a) => a.l === 0 && a.k === 'pool')], function* (add) {
    const b = new MeshBuilder();
    const plot = plotOf(doc);
    flat(b, plot, doc.areas.filter((a) => a.l === 0 && a.k === 'pool').map((p) => p.pts), 0, true, { mat: rows.row(doc.plot.f), room: 0 }, 1.2);
    band(b, plot, -0.5, 0, { mat: rows.row({ s: 'concrete', c: '#8b867e' }), room: 0 }, true, 4);
    add('ground', 0, b);
    yield;
  });
  yield* part('ground', [doc.base, doc.shell, doc.plot, ...storey(0)], function* (add) {
    yield* ground(doc, plans[0]!, rows, add, cutNo);
    yield;
  });
  for (const k of memory.parts.keys()) if (k.startsWith('level') && Number(k.slice(5)) >= doc.levels.length) memory.parts.delete(k);
  return { chunks, finishes: rows.list, cuts, leaves: all, plans };
}

const near = (poly: readonly Pt[], c: Pt): boolean => inside(poly, c[0], c[1]) || poly.some((p, i) => onSegment(p[0], p[1], ...poly[(i + 1) % poly.length]!, c[0], c[1]).d < 0.05);

/** The flat top between two outlines with the same number of points. */
function ring(b: MeshBuilder, p: readonly Pt[], q: readonly Pt[], y: number, tag: { mat: number; room: number }): void {
  p.forEach((a, i) => {
    const j = (i + 1) % p.length;
    b.quad([a[0], y, a[1]], [p[j]![0], y, p[j]![1]], [q[j]![0], y, q[j]![1]], [q[i]![0], y, q[i]![1]], [0, 1, 0], tag);
  });
}

function stairs(job: WallJob, kind: 'closed' | 'floating', f: Finish, rail: 'glass' | 'bars' | 'none', g: ReturnType<typeof flightOf>, elev: number, room: number, up: Plan | null): void {
  const { solid, rows } = job;
  const d: V3 = [g.dir[0], 0, g.dir[1]];
  const side: V3 = [-g.dir[1], 0, g.dir[0]];
  const w = Math.abs(g.dir[0]) > 0.5 ? g.rect.z1 - g.rect.z0 : g.rect.x1 - g.rect.x0;
  const tread = { mat: rows.row(f), room };
  const white = { mat: rows.row(TRIM), room };
  const metal = { mat: rows.row({ s: 'blackmetal', c: '#222426' }), room };
  const go = g.run / g.steps;
  for (let i = 0; i < g.steps; i++) {
    const c = (i + 0.5) * go;
    const x = g.foot[0] + g.dir[0] * c;
    const z = g.foot[1] + g.dir[1] * c;
    const y = elev + (i + 1) * g.rise;
    if (kind === 'floating') solid.box([x, y - 0.03, z], side, [0, 1, 0], d, [w / 2 - 0.02, 0.03, go / 2 + 0.012], tread);
    else {
      solid.box([x, y - 0.015, z], side, [0, 1, 0], d, [w / 2, 0.015, go / 2 + 0.012], tread);
      solid.box([x, (elev + y - 0.03) / 2, z], side, [0, 1, 0], d, [w / 2 - 0.01, (y - 0.03 - elev) / 2, go / 2], white, 'b');
    }
  }
  const slope = Math.hypot(g.run, g.climb);
  const along: V3 = [(g.dir[0] * g.run) / slope, g.climb / slope, (g.dir[1] * g.run) / slope];
  const nrm: V3 = [(-g.dir[0] * g.climb) / slope, g.run / slope, (-g.dir[1] * g.climb) / slope];
  const mid: V3 = [(g.foot[0] + g.head[0]) / 2, elev + g.climb / 2, (g.foot[1] + g.head[1]) / 2];
  if (kind === 'floating') solid.box([mid[0], mid[1] - 0.13, mid[2]], along, nrm, side, [slope / 2 - 0.06, 0.07, 0.045], metal);
  if (rail === 'none') return;
  for (const s of [1, -1]) {
    const o = (w / 2 - 0.02) * s;
    railing(job, [g.foot[0] + side[0] * o, g.foot[1] + side[2] * o], [g.head[0] + side[0] * o, g.head[1] + side[2] * o], elev + 0.12, elev + g.climb, 0.92, rail, room);
  }
  // around the hole upstairs, except where one arrives and where a wall stands
  if (!up) return;
  const top = elev + g.climb;
  const no = up.rooms.find((r) => inside(r.poly, g.head[0] + g.dir[0] * 0.3, g.head[1] + g.dir[1] * 0.3))?.no ?? 0;
  const c = (u: number, o: number): [number, number] => [g.foot[0] + g.dir[0] * u + side[0] * o, g.foot[1] + g.dir[1] * u + side[2] * o];
  const long = Math.abs(g.dir[0]) > 0.5 ? g.well.x1 - g.well.x0 : g.well.z1 - g.well.z0;
  const from = g.run - long;
  for (const [a, b] of [[c(from, w / 2 + 0.03), c(g.run, w / 2 + 0.03)], [c(from, -w / 2 - 0.03), c(g.run, -w / 2 - 0.03)], [c(from - 0.03, w / 2 + 0.03), c(from - 0.03, -w / 2 - 0.03)]] as const) {
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (up.sides.some((q) => onSegment(q.p0[0], q.p0[1], q.p1[0], q.p1[1], m[0], m[1]).d < 0.3)) continue;
    railing(job, a, b, top, top, 0.95, rail, no);
  }
}

function balcony(job: WallJob, a: Area, plan: Plan, elev: number): void {
  const tag = { mat: job.rows.row(a.f), room: 0 };
  // the boards lie on the flat roof below them
  flat(job.solid, a.pts, plan.outlines, elev + 0.014, true, tag, 0.6);
  const under = { mat: job.rows.row(TRIM), room: 0 };
  flat(job.solid, a.pts, plan.outlines, elev - SLAB, false, under, 0.6);
  band(job.solid, a.pts, elev - SLAB, elev + 0.014, under);
  if (a.rail === 'none' || !a.rail) return;
  a.pts.forEach((p, i) => {
    const q = a.pts[(i + 1) % a.pts.length]!;
    const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (plan.sides.some((s) => onSegment(s.p0[0], s.p0[1], s.p1[0], s.p1[1], m[0], m[1]).d < 0.35)) return;
    railing(job, p, q, elev, elev, 1.0, a.rail as 'glass' | 'bars', 0);
  });
}

// ---- roofs ------------------------------------------------------------------------------------------------------------------

function pitchedRoof(b: MeshBuilder, rows: MaterialRows, r: Roof, base: number, edge: Finish): void {
  const turned = r.r === 1;
  const w = (turned ? r.d : r.w) / 2 + r.o;
  const d = (turned ? r.w : r.d) / 2 + r.o;
  const k = Math.tan((r.p * Math.PI) / 180);
  const eave = base - r.o * k;
  const mat = { mat: rows.row(r.f), room: 0 };
  const wall = { mat: rows.row(edge), room: 0 };
  const T = 0.14;
  const at = (x: number, y: number, z: number): V3 => (turned ? [r.x + z, y, r.z + x] : [r.x + x, y, r.z + z]);
  const dirn = (x: number, y: number, z: number): V3 => {
    const L = Math.hypot(x, y, z);
    return turned ? [z / L, y / L, x / L] : [x / L, y / L, z / L];
  };
  /** One sloping face with its thickness: corners from the eave up, texture straight up the slope. */
  const slope = (pts: V3[], n: V3) => {
    const up = pts.map((p): V3 => [p[0], p[1] + T, p[2]]);
    const [p0, p1] = [up[0]!, up[1]!];
    const e: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const L = Math.hypot(...e);
    const ex = e.map((v) => v / L);
    const uy: V3 = [n[1]! * ex[2]! - n[2]! * ex[1]!, n[2]! * ex[0]! - n[0]! * ex[2]!, n[0]! * ex[1]! - n[1]! * ex[0]!];
    const flipV = uy[1] < 0 ? -1 : 1;
    const put = (list: V3[], nn: V3, tag: typeof mat) => {
      const ids = list.map((p) => {
        const q = [p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]] as const;
        return b.vertex(p, nn, q[0] * ex[0]! + q[1] * ex[1]! + q[2] * ex[2]!, (q[0] * uy[0] + q[1] * uy[1] + q[2] * uy[2]) * flipV, tag);
      });
      b.face(ids, nn);
    };
    put(up, n, mat);
    put(pts, [-n[0], -n[1], -n[2]], wall);
    // the edges: fascia boards
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!;
      const m: V3 = [(q[2] - p[2]), 0, -(q[0] - p[0])];
      const LL = Math.hypot(...m) || 1;
      const c: V3 = [pts.reduce((s, v) => s + v[0], 0) / pts.length, 0, pts.reduce((s, v) => s + v[2], 0) / pts.length];
      const out = (p[0] - c[0]) * m[0] + (p[2] - c[2]) * m[2] >= 0 ? 1 : -1;
      b.quad(p, q, [q[0], q[1] + T, q[2]], [p[0], p[1] + T, p[2]], [(m[0] / LL) * out, 0, (m[2] / LL) * out], wall);
    });
  };
  if (r.k === 'shed') {
    const rise = 2 * d * k;
    slope([at(-w, eave, d), at(w, eave, d), at(w, eave + rise, -d), at(-w, eave + rise, -d)], dirn(0, 1, k));
    const g = d - r.o;
    const hw = w - r.o;
    const h = base + 2 * g * k;
    b.quad(at(-hw, base, -g), at(hw, base, -g), at(hw, h, -g), at(-hw, h, -g), dirn(0, 0, -1), wall, 0, 0, 0.8);
    for (const s of [1, -1]) b.quad(at(s * hw, base, g), at(s * hw, base, -g), at(s * hw, h, -g), at(s * hw, base, g), dirn(s, 0, 0), wall);
    return;
  }
  const rise = d * k;
  const top = eave + rise;
  const half = r.k === 'gable' ? w : r.k === 'pyramid' ? 0 : Math.max(0, w - d);
  for (const s of [1, -1]) {
    const pts = half > 0.01 ? [at(-w * s, eave, d * s), at(w * s, eave, d * s), at(half * s, top, 0), at(-half * s, top, 0)] : [at(-w * s, eave, d * s), at(w * s, eave, d * s), at(0, top, 0)];
    slope(pts, dirn(0, 1, k * s));
    if (r.k !== 'gable') {
      const run = w - half;
      slope([at(w * s, eave, d * s), at(w * s, eave, -d * s), at(half * s, top, 0)], dirn(rise * s, run, 0));
    } else {
      const g = d - r.o;
      const x = (w - r.o) * s;
      const apex = base + g * k;
      const n = dirn(s, 0, 0);
      const tag = wall;
      const a = at(x, base, g);
      const c = at(x, base, -g);
      const e = at(x, apex, 0);
      b.face([b.vertex(a, n, 0, 0, tag), b.vertex(c, n, 2 * g, 0, tag), b.vertex(e, n, g, apex - base, tag)], n);
    }
  }
  if (half > 0.01) {
    const c = { mat: rows.row(r.f), room: 0 };
    b.box([r.x, top + T + 0.02, r.z], turned ? [0, 0, 1] : [1, 0, 0], [0, 1, 0], turned ? [1, 0, 0] : [0, 0, 1], [half, 0.05, 0.11], c);
  }
}

// ---- plot ---------------------------------------------------------------------------------------------------------------------

const RISE: Record<Area['k'], number> = { terrace: 0, path: 0.025, drive: 0.02, pool: 0, lawn: 0.012, bed: 0.06 };
export const POOL_DEPTH = 1.35;

function plotOf(doc: HomeDoc): Pt[] {
  const w = doc.plot.w / 2;
  const d = doc.plot.d / 2;
  return [[-w, -d], [w, -d], [w, d], [-w, d]];
}

function* ground(doc: HomeDoc, plan: Plan, rows: MaterialRows, add: (k: ChunkKind, l: number, b: MeshBuilder) => void, cutNo: ReadonlyMap<string, number>): Steps<void> {
  const b = new MeshBuilder();
  const water = new MeshBuilder();
  const glass = new MeshBuilder();
  const areas = doc.areas.filter((a) => a.l === 0);
  const pools = areas.filter((a) => a.k === 'pool');
  for (const a of areas) {
    const tag = { mat: rows.row(a.f), room: 0 };
    if (a.k === 'pool') {
      const rim = rows.row({ s: 'marblebeige', c: '#ffffff' });
      const outer = grow(a.pts, 0.32);
      ring(b, outer, a.pts, 0.05, { mat: rim, room: 0 });
      band(b, outer, 0, 0.05, { mat: rim, room: 0 });
      band(b, a.pts, -POOL_DEPTH, 0.05, tag, false);
      flat(b, a.pts, [], -POOL_DEPTH, true, tag, 0.8);
      flat(water, a.pts, [], -0.06, true, { mat: rows.row({ s: 'water', c: '#8fd3dc' }), room: 0 }, 0.8);
      continue;
    }
    const y = a.k === 'terrace' ? Math.max(0.03, doc.base) : RISE[a.k];
    flat(b, a.pts, [...pools.map((p) => p.pts), ...plan.outlines], y, true, tag, 0.7);
    band(b, a.pts, 0, y, a.k === 'terrace' ? { mat: rows.row(doc.shell.edge), room: 0 } : tag);
    if (a.k === 'bed') for (let i = 0; i < a.pts.length; i++) bar(b, ...a.pts[i]!, ...a.pts[(i + 1) % a.pts.length]!, 0.05, 0, 0.12, { mat: rows.row({ s: 'blackmetal', c: '#3a3632' }), room: 0 });
  }
  yield;
  // foundation
  if (doc.base > 0.01) for (const o of plan.outlines) band(b, o, 0, doc.base, { mat: rows.row(doc.shell.edge), room: 0 });
  // steps in front of doors that lead outside
  for (const s of plan.sides) {
    if (s.room >= 0 || plan.sides[s.twin]!.room < 0 || doc.base < 0.12) continue;
    const w = s.wall;
    const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const n: Pt = [-(s.p1[1] - s.p0[1]), s.p1[0] - s.p0[0]];
    const LL = Math.hypot(n[0], n[1]) || 1;
    for (const o of plan.openings.get(w.id) ?? []) {
      if (o.y > 0 || o.k === 'garage' || o.at < Math.min(s.s0, s.s1) || o.at > Math.max(s.s0, s.s1)) continue;
      const x = w.ax + ((w.bx - w.ax) * o.at) / L + (n[0] / LL) * (w.t / 2 + 0.25);
      const z = w.az + ((w.bz - w.az) * o.at) / L + (n[1] / LL) * (w.t / 2 + 0.25);
      if (areas.some((a) => a.k === 'terrace' && inside(a.pts, x, z))) continue;
      const steps = Math.max(1, Math.ceil(doc.base / 0.17) - 1);
      for (let i = 0; i < steps; i++) {
        const y = (doc.base * (steps - i)) / (steps + 1);
        const far = w.t / 2 + (i + 1) * 0.34;
        const cx = w.ax + ((w.bx - w.ax) * o.at) / L + (n[0] / LL) * (far / 2 + w.t / 4);
        const cz = w.az + ((w.bz - w.az) * o.at) / L + (n[1] / LL) * (far / 2 + w.t / 4);
        b.box([cx, y / 2, cz], [(w.bx - w.ax) / L, 0, (w.bz - w.az) / L], [0, 1, 0], [n[0] / LL, 0, n[1] / LL], [o.sw / 2 + 0.25, y / 2, far / 2 - w.t / 4], { mat: rows.row({ s: 'concrete', c: '#ffffff' }), room: 0 }, 'b');
      }
    }
  }
  const job: WallJob = { solid: b, glass, rows, elev: 0, height: doc.levels[0]!, cutOf: (w) => cutNo.get(w.id) ?? 0, roomNo: () => 0 };
  buildOutdoorWalls(doc, 0, job);
  add('ground', 0, b);
  add('glass', 0, glass);
  add('water', 0, water);
}
