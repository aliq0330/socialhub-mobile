/**
 * What a home is for the people in it: per level the walls, furniture and railings nobody walks through, the seats and beds, the stairs between the levels and
 * the height of the floor. Handed to the Multiplayer World Engine as ordinary layouts. That engine counts z forwards, the home counts it towards the viewer:
 * every z changes its sign here and nowhere else.
 */
import { PIECES } from './catalog.ts';
import { footprint } from './edit.ts';
import { boundsOf, dist, inside, onSegment, turn, type Rect as Box } from './geom.ts';
import { isDoor } from './openings.ts';
import { plansOf, roomAt, type Plan } from './plan.ts';
import { flightOf, progress, type Flight } from './stairs.ts';
import { elevation, type HomeDoc, type Pt, type Wall } from './types.ts';

interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
/** The fields of a world layout (`world/engine/types.ts`), with the height and pose of a seat added. */
export interface HomeSeat {
  id: string;
  x: number;
  z: number;
  rot: number;
  y: number;
  pose: 'sit' | 'lie';
}
export interface HomeLayout {
  venueId: string;
  bounds: Rect;
  colliders: readonly Rect[];
  spawnPoints: readonly { x: number; z: number; rot: number }[];
  seats: readonly HomeSeat[];
  interactionPoints: readonly never[];
  capacityTier: 'small';
  capacity: { default: number; max: number };
  theme: 'indoor';
  sceneAssetId: string;
}

export interface HomeWalk {
  layouts: readonly HomeLayout[];
  /** The level a person is on after a step. */
  levelAfter(level: number, x: number, z: number): number;
  /** Height of the ground under a person (world coordinates). */
  heightAt(level: number, x: number, z: number): number;
  plans: readonly Plan[];
}

export const HOME_VENUE = 'my-home';
const flip = (b: Box): Rect => ({ minX: b.x0, maxX: b.x1, minZ: -b.z1, maxZ: -b.z0 });

/** A turned box as straight ones: exact for quarter turns, a chain of small squares otherwise. */
export function boxesOf(corners: readonly Pt[], trim = 0): Box[] {
  const [a, b, , d] = corners as [Pt, Pt, Pt, Pt];
  const w = dist(a[0], a[1], b[0], b[1]);
  const h = dist(a[0], a[1], d[0], d[1]);
  const ux = (b[0] - a[0]) / (w || 1);
  const uz = (b[1] - a[1]) / (w || 1);
  if (Math.min(Math.abs(ux), Math.abs(uz)) < 0.02 || Math.max(w, h) < 0.25) {
    const r = boundsOf(corners);
    const t = Math.min(trim, (r.x1 - r.x0) / 2 - 0.01, (r.z1 - r.z0) / 2 - 0.01);
    return [{ x0: r.x0 + t, x1: r.x1 - t, z0: r.z0 + t, z1: r.z1 - t }];
  }
  const vx = (d[0] - a[0]) / (h || 1);
  const vz = (d[1] - a[1]) / (h || 1);
  const step = Math.max(0.12, Math.min(w, h, 0.45));
  const n = Math.max(1, Math.ceil(w / step));
  const m = Math.max(1, Math.ceil(h / step));
  const out: Box[] = [];
  const half = step * 0.42;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (i > 0 && j > 0 && i < n - 1 && j < m - 1) continue;
      const s = ((i + 0.5) * w) / n;
      const t = ((j + 0.5) * h) / m;
      const x = a[0] + ux * s + vx * t;
      const z = a[1] + uz * s + vz * t;
      out.push({ x0: x - half, x1: x + half, z0: z - half, z1: z + half });
    }
  }
  return out;
}

function wallBoxes(w: Wall, s0: number, s1: number, gaps: readonly [number, number][]): Box[] {
  const L = dist(w.ax, w.az, w.bx, w.bz);
  const ux = (w.bx - w.ax) / L;
  const uz = (w.bz - w.az) / L;
  let runs: [number, number][] = [[Math.min(s0, s1), Math.max(s0, s1)]];
  for (const [g0, g1] of gaps) runs = runs.flatMap(([p, q]): [number, number][] => (g1 <= p || g0 >= q ? [[p, q]] : [[p, g0], [g1, q]]));
  const h = w.t / 2;
  return runs.filter(([p, q]) => q - p > 0.02).flatMap(([p, q]) => {
    const at = (s: number, o: number): Pt => [w.ax + ux * s - uz * o, w.az + uz * s + ux * o];
    return boxesOf([at(p, h), at(q, h), at(q, -h), at(p, -h)]);
  });
}

/** The parts of a rectangle that are not ground, as few boxes as a simple sweep finds. */
function voids(b: Box, ground: (x: number, z: number) => boolean, cell = 0.2): Box[] {
  const nx = Math.ceil((b.x1 - b.x0) / cell);
  const nz = Math.ceil((b.z1 - b.z0) / cell);
  const open: Box[] = [];
  const done: Box[] = [];
  for (let j = 0; j < nz; j++) {
    const row: Box[] = [];
    let from = -1;
    for (let i = 0; i <= nx; i++) {
      const solid = i < nx && !ground(b.x0 + (i + 0.5) * cell, b.z0 + (j + 0.5) * cell);
      if (solid && from < 0) from = i;
      if (!solid && from >= 0) {
        row.push({ x0: b.x0 + from * cell, x1: b.x0 + i * cell, z0: b.z0 + j * cell, z1: b.z0 + (j + 1) * cell });
        from = -1;
      }
    }
    const next: Box[] = [];
    for (const r of row) {
      const k = open.findIndex((o) => Math.abs(o.x0 - r.x0) < 1e-6 && Math.abs(o.x1 - r.x1) < 1e-6);
      if (k >= 0) {
        const o = open.splice(k, 1)[0]!;
        o.z1 = r.z1;
        next.push(o);
      } else next.push(r);
    }
    done.push(...open);
    open.length = 0;
    open.push(...next);
  }
  return [...done, ...open];
}

function stairBoxes(f: Flight, lower: boolean): Box[] {
  const { dir } = f;
  const r = lower ? f.rect : f.well;
  const t = 0.06;
  const long: Box[] = dir[0] === 0 ? [{ ...r, x0: r.x0 - t, x1: r.x0 }, { ...r, x0: r.x1, x1: r.x1 + t }] : [{ ...r, z0: r.z0 - t, z1: r.z0 }, { ...r, z0: r.z1, z1: r.z1 + t }];
  // below the upper end is air or a wall, above the lower end a hole: closed on that level
  const long1 = Math.abs(dir[0]) > 0.5 ? r.x1 - r.x0 : r.z1 - r.z0;
  const [ex, ez] = lower ? f.head : [f.head[0] - dir[0] * long1, f.head[1] - dir[1] * long1];
  const w = 0.12;
  const end: Box = dir[0] === 0 ? { x0: r.x0, x1: r.x1, z0: ez - w, z1: ez + w } : { x0: ex - w, x1: ex + w, z0: r.z0, z1: r.z1 };
  return [...long, end];
}

export function walkOf(doc: HomeDoc, plans: readonly Plan[] = plansOf(doc)): HomeWalk {
  const hw = doc.plot.w / 2;
  const hd = doc.plot.d / 2;
  const plot: Box = { x0: -hw, x1: hw, z0: -hd, z1: hd };
  const bounds = flip(plot);
  const flights = doc.stairs.map((s) => ({ s, f: flightOf(s, doc) }));
  const inBox = (b: Box, x: number, z: number, g = 0) => x > b.x0 - g && x < b.x1 + g && z > b.z0 - g && z < b.z1 + g;

  const layouts = doc.levels.map((_, l): HomeLayout => {
    const plan = plans[l]!;
    const boxes: Box[] = [];
    // walls: one half of every joined piece is enough, both have the same middle line
    plan.sides.forEach((s, i) => {
      if (i > s.twin) return;
      const t = plan.sides[s.twin]!;
      const gaps = (plan.openings.get(s.wall.id) ?? []).filter(isDoor).map((o): [number, number] => [o.at - o.sw / 2 - 0.05, o.at + o.sw / 2 + 0.05]);
      const lo = Math.min(s.s0, s.s1, t.s0, t.s1);
      const hi = Math.max(s.s0, s.s1, t.s0, t.s1);
      boxes.push(...wallBoxes(s.wall, lo, hi, gaps));
    });
    for (const w of doc.walls) if (w.l === l && w.k !== 'wall' && w.k !== 'glass') boxes.push(...wallBoxes({ ...w, t: Math.max(w.t, 0.1) }, 0, dist(w.ax, w.az, w.bx, w.bz), []));
    for (const { s, f } of flights) {
      if (s.l === l) boxes.push(...stairBoxes(f, true));
      if (s.l === l - 1) boxes.push(...stairBoxes(f, false));
    }
    if (l === 0) for (const a of doc.areas) if (a.l === 0 && a.k === 'pool') boxes.push(...voids(boundsOf(a.pts), (x, z) => !inside(a.pts, x, z)));
    if (l > 0) {
      const balconies = doc.areas.filter((a) => a.l === l);
      const walls = plan.sides;
      boxes.push(...voids(plot, (x, z) => {
        if (roomAt(plan, x, z) || balconies.some((a) => inside(a.pts, x, z))) return true;
        if (flights.some(({ s, f }) => s.l === l - 1 && inBox(f.well, x, z))) return true;
        return walls.some((s) => onSegment(s.p0[0], s.p0[1], s.p1[0], s.p1[1], x, z).d < 0.12);
      }));
    }
    const seats: HomeSeat[] = [];
    for (const i of doc.items) {
      const p = PIECES[i.k]!;
      if (i.l !== l) continue;
      const low = i.y + p.min[1] * i.s;
      const high = i.y + p.max[1] * i.s;
      if (p.walk) {
        for (const c of footprint(i, -0.1)) boxes.push({ x0: c[0] - 0.1, x1: c[0] + 0.1, z0: c[1] - 0.1, z1: c[1] + 0.1 });
      } else if (!p.step && low < 1.3 && high - Math.max(0, low) > 0.12 && p.place !== 'ceiling' && !(p.place === 'wall' && p.max[2] - p.min[2] < 0.15)) {
        const tree = p.cat === 'garden' && i.k.startsWith('tree_') && p.max[1] > 2;
        const f = tree ? footprint({ ...i, s: 0.35 / Math.max(p.max[0], p.max[2]) }) : p.cat === 'plants' ? footprint({ ...i, s: i.s * 0.5 }) : footprint(i);
        // the engine's people are wide: the edges of furniture give way by a hand's breadth, so that rooms are walked as in a real home
        boxes.push(...boxesOf(f, p.seats ? 0.17 : 0.13));
      }
      p.seats?.forEach(([sx, sy, sz, deg, pose], n) => {
        const q = turn(sx * i.s, sz * i.s, i.r);
        const a = ((i.r + deg) * Math.PI) / 180;
        seats.push({ id: `${i.id}-${n}`, x: i.x + q[0], z: -(i.z + q[1]), rot: Math.atan2(Math.sin(a), -Math.cos(a)), y: i.y + sy * i.s, pose });
      });
    }
    return { venueId: HOME_VENUE, bounds, colliders: boxes.filter((b) => b.x1 > b.x0 && b.z1 > b.z0).map(flip), spawnPoints: [], seats, interactionPoints: [], capacityTier: 'small', capacity: { default: 12, max: 20 }, theme: 'indoor', sceneAssetId: HOME_VENUE };
  });

  const spawn = spawnPoints(doc, plans[0]!, layouts[0]!);
  const ready = layouts.map((l) => ({ ...l, spawnPoints: spawn }));
  const terraces = doc.areas.filter((a) => a.k === 'terrace');

  return {
    layouts: ready,
    plans,
    levelAfter(level, x, z) {
      for (const { s, f } of flights) {
        const t = progress(f, x, -z);
        if (s.l === level && inBox(f.rect, x, -z) && t > 0.55) return level + 1;
        if (s.l === level - 1 && inBox(f.well, x, -z) && t < 0.45) return level - 1;
      }
      return level;
    },
    heightAt(level, x, wz) {
      const z = -wz;
      for (const { s, f } of flights) if ((s.l === level && inBox(f.rect, x, z, 0.02)) || (s.l === level - 1 && inBox(f.well, x, z, 0.02))) return elevation(doc, s.l) + Math.min(1, Math.max(0, progress(f, x, z))) * f.climb;
      if (level > 0) return elevation(doc, level);
      if (roomAt(plans[0], x, z) || plans[0]!.outlines.some((o) => inside(o, x, z))) return doc.base;
      return terraces.some((a) => a.l === 0 && inside(a.pts, x, z)) ? doc.base : 0;
    },
  };
}

/** Visitors arrive in front of the entrance, looking at the door. */
function spawnPoints(doc: HomeDoc, plan: Plan, layout: HomeLayout): HomeLayout['spawnPoints'] {
  const free = (x: number, z: number) => {
    const b = layout.bounds;
    if (x < b.minX + 0.5 || x > b.maxX - 0.5 || z < b.minZ + 0.5 || z > b.maxZ - 0.5) return false;
    return !layout.colliders.some((c) => x > c.minX - 0.4 && x < c.maxX + 0.4 && z > c.minZ - 0.4 && z < c.maxZ + 0.4) && !layout.seats.some((s) => Math.hypot(s.x - x, s.z - z) < 0.75);
  };
  let door: { x: number; z: number; nx: number; nz: number } | null = null;
  let best = -1;
  for (const o of doc.openings) {
    const w = doc.walls.find((v) => v.id === o.w);
    if (!w || w.l !== 0 || !isDoor(o) || o.k === 'garage') continue;
    const L = dist(w.ax, w.az, w.bx, w.bz);
    const x = w.ax + ((w.bx - w.ax) * o.at) / L;
    const z = w.az + ((w.bz - w.az) * o.at) / L;
    for (const s of [1, -1]) {
      const nx = (-(w.bz - w.az) / L) * s;
      const nz = ((w.bx - w.ax) / L) * s;
      if (roomAt(plan, x + nx * (w.t / 2 + 0.2), z + nz * (w.t / 2 + 0.2)) || !roomAt(plan, x - nx * (w.t / 2 + 0.2), z - nz * (w.t / 2 + 0.2))) continue;
      const score = o.k === 'entrance' ? 3 : o.k.startsWith('door') ? 2 : 1;
      if (score > best) {
        best = score;
        door = { x, z, nx, nz };
      }
    }
  }
  const d = door ?? { x: 0, z: doc.plot.d / 2 - 4, nx: 0, nz: 1 };
  const out: { x: number; z: number; rot: number }[] = [];
  for (const far of [1.8, 2.8, 3.8, 1.2, 5]) {
    for (const side of [0, 1, -1, 2, -2]) {
      const x = d.x + d.nx * far - d.nz * side;
      const z = -(d.z + d.nz * far + d.nx * side);
      if (out.length < 8 && free(x, z)) out.push({ x, z, rot: Math.atan2(-d.nx, d.nz) });
    }
  }
  if (out.length) return out;
  // crowded entrance: the first free spot of the plot
  const b = layout.bounds;
  for (let z = b.minZ + 1; z < b.maxZ; z += 0.5) for (let x = b.minX + 1; x < b.maxX; x += 0.5) if (free(x, z)) return [{ x, z, rot: 0 }];
  return [{ x: b.minX + 0.6, z: b.minZ + 0.6, rot: 0 }];
}
