/**
 * The floor plan of one level: walls cut where they meet, clean mitred corners, and the rooms they close. Everything that draws, lights, furnishes or
 * walks through a home starts from this. Pure; the same walls always give the same plan.
 */
import { areaOf, boundsOf, dist, inside, meet, mod, onSegment, simplify } from './geom.ts';
import type { HomeDoc, Opening, Pt, RoomInfo, Wall } from './types.ts';

/** One side of a piece of wall between two joints. Walks with the room on its left (on paper). */
export interface Side {
  /** Index of the opposite side. */
  twin: number;
  wall: Wall;
  /** Side A of the wall (its left when walking a -> b)? */
  a: boolean;
  from: number;
  to: number;
  /** The visible surface: from corner to corner. */
  p0: Pt;
  p1: Pt;
  /** The same two points measured along the wall from its point a. */
  s0: number;
  s1: number;
  /** Index of the room it looks into, -1 = outside. */
  room: number;
  next: number;
  /** A free end: the wall stops at `to`. */
  end: boolean;
}

export interface Room {
  /** 1.. within the whole house; 0 is outside. */
  no: number;
  level: number;
  /** Net outline between the walls. */
  poly: Pt[];
  holes: Pt[][];
  area: number;
  sides: number[];
  /** A point well inside (labels, cameras). */
  mid: Pt;
  info: RoomInfo | null;
}

export interface Plan {
  level: number;
  sides: Side[];
  rooms: Room[];
  /** Outer contours of the closed parts of the building, on the outside of the walls. */
  outlines: Pt[][];
  /** Openings by wall. */
  openings: ReadonlyMap<string, readonly Opening[]>;
}

const JOIN = 0.02;
export const closes = (w: Wall): boolean => w.k === 'wall' || w.k === 'glass';

interface Edge {
  wall: Wall;
  u: number;
  v: number;
}

function graph(walls: readonly Wall[]): { nodes: Pt[]; edges: Edge[] } {
  const nodes: Pt[] = [];
  const node = (x: number, z: number): number => {
    const i = nodes.findIndex((n) => dist(n[0], n[1], x, z) < JOIN);
    if (i >= 0) return i;
    nodes.push([x, z]);
    return nodes.length - 1;
  };
  for (const w of walls) {
    node(w.ax, w.az);
    node(w.bx, w.bz);
  }
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const p = walls[i]!;
      const q = walls[j]!;
      const m = meet(p.ax, p.az, p.bx - p.ax, p.bz - p.az, q.ax, q.az, q.bx - q.ax, q.bz - q.az);
      if (m && onSegment(p.ax, p.az, p.bx, p.bz, m[0], m[1]).d < 1e-6 && onSegment(q.ax, q.az, q.bx, q.bz, m[0], m[1]).d < 1e-6) node(m[0], m[1]);
    }
  }
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const wall of walls) {
    const on: [number, number][] = [];
    nodes.forEach((n, i) => {
      const s = onSegment(wall.ax, wall.az, wall.bx, wall.bz, n[0], n[1]);
      if (s.d < JOIN) on.push([s.at, i]);
    });
    on.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i + 1 < on.length; i++) {
      const [u, v] = [on[i]![1], on[i + 1]![1]];
      const key = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (u === v || seen.has(key)) continue;
      seen.add(key);
      edges.push({ wall, u, v });
    }
  }
  return { nodes, edges };
}

/** The sides of a set of walls, joined at their corners, and the closed loops they form. */
export function joinWalls(walls: readonly Wall[]): { sides: Side[]; loops: { sides: number[]; poly: Pt[]; area: number }[] } {
  const { nodes, edges } = graph(walls);
  const sides: Side[] = [];
  const out: number[][] = nodes.map(() => []);
  for (const e of edges) {
    const i = sides.length;
    const along = (e.wall.bx - e.wall.ax) * (nodes[e.v]![0] - nodes[e.u]![0]) + (e.wall.bz - e.wall.az) * (nodes[e.v]![1] - nodes[e.u]![1]) > 0;
    for (const [from, to, a] of [[e.u, e.v, along], [e.v, e.u, !along]] as const) {
      out[from]!.push(sides.length);
      sides.push({ twin: i + (sides.length === i ? 1 : 0), wall: e.wall, a, from, to, p0: [0, 0], p1: [0, 0], s0: 0, s1: 0, room: -1, next: -1, end: false });
    }
  }
  const dir = (s: Side): Pt => {
    const [ax, az] = nodes[s.from]!;
    const [bx, bz] = nodes[s.to]!;
    const L = Math.hypot(bx - ax, bz - az);
    return [(bx - ax) / L, (bz - az) / L];
  };
  const dirs = sides.map(dir);
  const angle = (i: number) => Math.atan2(dirs[i]![1], dirs[i]![0]);
  for (const list of out) list.sort((a, b) => angle(a) - angle(b));
  // at the end of a side turn as far right as possible around the corner: that keeps the same room on the left
  sides.forEach((s) => {
    const list = out[s.to]!;
    s.next = list[mod(list.indexOf(s.twin) - 1, list.length)]!;
    s.end = s.next === s.twin;
  });
  sides.forEach((s, i) => {
    const n = sides[s.next]!;
    const [x, z] = nodes[s.to]!;
    const [dx, dz] = dirs[i]!;
    const [ex, ez] = dirs[s.next]!;
    const h = s.wall.t / 2;
    const g = n.wall.t / 2;
    const a: Pt = [x - dz * h, z + dx * h];
    const b: Pt = [x - ez * g, z + ex * g];
    const m = s.end ? null : meet(a[0], a[1], dx, dz, b[0], b[1], ex, ez);
    if (m && dist(m[0], m[1], x, z) < 6 * Math.max(h, g)) {
      s.p1 = m;
      n.p0 = m;
    } else {
      s.p1 = a;
      n.p0 = b;
    }
  });
  for (const s of sides) {
    const w = s.wall;
    const L = dist(w.ax, w.az, w.bx, w.bz);
    const at = (p: Pt) => ((p[0] - w.ax) * (w.bx - w.ax) + (p[1] - w.az) * (w.bz - w.az)) / L;
    s.s0 = at(s.p0);
    s.s1 = at(s.p1);
  }
  const loops: { sides: number[]; poly: Pt[]; area: number }[] = [];
  const done = new Uint8Array(sides.length);
  sides.forEach((_, start) => {
    if (done[start]) return;
    const ring: number[] = [];
    for (let i = start; !done[i]; i = sides[i]!.next) {
      done[i] = 1;
      ring.push(i);
    }
    const poly = simplify(ring.flatMap((i) => [sides[i]!.p0, sides[i]!.p1]));
    loops.push({ sides: ring, poly, area: areaOf(ring.map((i) => nodes[sides[i]!.from]!)) });
  });
  return { sides, loops };
}

/** A point inside the outline, away from its edges: the best of a small grid. */
function middle(poly: readonly Pt[], holes: readonly Pt[][]): Pt {
  const b = boundsOf(poly);
  let best: Pt = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  let far = -1;
  const edges = [poly, ...holes];
  for (let i = 1; i < 12; i++) {
    for (let j = 1; j < 12; j++) {
      const x = b.x0 + ((b.x1 - b.x0) * i) / 12;
      const z = b.z0 + ((b.z1 - b.z0) * j) / 12;
      if (!inside(poly, x, z) || holes.some((h) => inside(h, x, z))) continue;
      let d = Infinity;
      for (const e of edges) for (let k = 0; k < e.length; k++) d = Math.min(d, onSegment(...e[k]!, ...e[(k + 1) % e.length]!, x, z).d);
      if (d > far + 1e-6) {
        far = d;
        best = [x, z];
      }
    }
  }
  return best;
}

/** The answers given last, by what they were made from: while something is dragged most levels of a house stay as they were. */
function lately<T>(most: number): (deps: readonly unknown[], make: () => T) => T {
  const kept: { deps: readonly unknown[]; value: T }[] = [];
  return (deps, make) => {
    const i = kept.findIndex((k) => k.deps.length === deps.length && k.deps.every((d, n) => d === deps[n]));
    const hit = i < 0 ? { deps, value: make() } : kept.splice(i, 1)[0]!;
    kept.unshift(hit);
    kept.length = Math.min(kept.length, most);
    return hit.value;
  };
}
const plansKept = lately<Plan>(8);
const piecesKept = lately<ReadonlyMap<string, readonly [number, number][]>>(8);

/** The free pieces of every wall of a level between its joints, measured along the wall: where a door may stand. */
export function wallPieces(walls: readonly Wall[], level: number): ReadonlyMap<string, readonly [number, number][]> {
  const mine = walls.filter((w) => w.l === level && closes(w));
  return piecesKept(mine, () => {
    const out = new Map<string, Map<string, [number, number]>>();
    for (const s of joinWalls(mine).sides) {
      const key = s.from < s.to ? `${s.from}-${s.to}` : `${s.to}-${s.from}`;
      const lo = Math.min(s.s0, s.s1);
      const hi = Math.max(s.s0, s.s1);
      const pieces = out.get(s.wall.id) ?? new Map<string, [number, number]>();
      const p = pieces.get(key);
      pieces.set(key, p ? [Math.max(p[0], lo), Math.min(p[1], hi)] : [lo, hi]);
      out.set(s.wall.id, pieces);
    }
    return new Map([...out].map(([id, p]) => [id, [...p.values()]]));
  });
}

/** One level. The same walls, doors and rooms give the same object again: compare plans with ===. */
export function planOf(doc: Pick<HomeDoc, 'walls' | 'openings' | 'rooms'>, level: number, firstNo = 1): Plan {
  const walls = doc.walls.filter((w) => w.l === level);
  const ids = new Set(walls.map((w) => w.id));
  return plansKept([level, firstNo, ...walls, '|', ...doc.openings.filter((o) => ids.has(o.w)), '|', ...doc.rooms.filter((r) => r.l === level)], () => makePlan(doc, level, firstNo));
}

function makePlan(doc: Pick<HomeDoc, 'walls' | 'openings' | 'rooms'>, level: number, firstNo: number): Plan {
  const { sides, loops } = joinWalls(doc.walls.filter((w) => w.l === level && closes(w)));
  const rooms: Room[] = [];
  const outer: typeof loops = [];
  for (const l of loops) {
    if (l.area > 0.4 && areaOf(l.poly) > 0.2) {
      const no = firstNo + rooms.length;
      for (const s of l.sides) sides[s]!.room = rooms.length;
      rooms.push({ no, level, poly: l.poly, holes: [], area: areaOf(l.poly), sides: l.sides, mid: [0, 0], info: null });
    } else outer.push(l);
  }
  const outlines: Pt[][] = [];
  for (const l of outer) {
    // the outside of a group of walls: a pillar in the middle of a room, or the outer contour of a house
    const p = l.poly[0];
    if (!p) continue;
    let host = -1;
    rooms.forEach((r, i) => {
      if (!l.sides.some((s) => sides[sides[s]!.twin]!.room === i) && inside(r.poly, p[0], p[1]) && (host < 0 || r.area < rooms[host]!.area)) host = i;
    });
    if (host >= 0) {
      const r = rooms[host]!;
      r.holes.push(l.poly);
      r.area -= Math.abs(areaOf(l.poly));
      for (const s of l.sides) sides[s]!.room = host;
    } else if (l.area < -0.4) outlines.push([...withoutEnds(l.sides, sides)].reverse());
  }
  for (const r of rooms) {
    r.mid = middle(r.poly, r.holes);
    r.info = doc.rooms.find((i) => i.l === level && inside(r.poly, i.x, i.z) && !r.holes.some((h) => inside(h, i.x, i.z))) ?? null;
  }
  const openings = new Map<string, Opening[]>();
  for (const o of doc.openings) {
    const list = openings.get(o.w);
    if (list) list.push(o);
    else openings.set(o.w, [o]);
  }
  return { level, sides, rooms, outlines, openings };
}

/** The outer contour without walls that stick out of the house. */
function withoutEnds(ring: readonly number[], sides: readonly Side[]): Pt[] {
  const both = new Set(ring);
  const list = ring.filter((i) => !both.has(sides[i]!.twin));
  const pts: Pt[] = [];
  list.forEach((i, k) => {
    const s = sides[i]!;
    const n = sides[list[(k + 1) % list.length]!]!;
    pts.push(s.p0);
    if (s.next === list[(k + 1) % list.length]) pts.push(s.p1);
    else {
      const m = meet(s.p0[0], s.p0[1], s.p1[0] - s.p0[0], s.p1[1] - s.p0[1], n.p0[0], n.p0[1], n.p1[0] - n.p0[0], n.p1[1] - n.p0[1]);
      pts.push(m ?? s.p1);
    }
  });
  return simplify(pts);
}

/** The plans of all levels, rooms numbered through the whole house. */
export function plansOf(doc: Pick<HomeDoc, 'walls' | 'openings' | 'rooms' | 'levels'>): Plan[] {
  let no = 1;
  return doc.levels.map((_, l) => {
    const p = planOf(doc, l, no);
    no += p.rooms.length;
    return p;
  });
}

export function roomAt(plan: Plan | undefined, x: number, z: number): Room | null {
  return plan?.rooms.find((r) => inside(r.poly, x, z) && !r.holes.some((h) => inside(h, x, z))) ?? null;
}
