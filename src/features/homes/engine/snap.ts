/** Helps the finger: points jump to corners, walls and a grid; furniture goes against walls, beside its neighbours and onto tables. */
import { PIECES, sizeOf } from './catalog.ts';
import { footprint } from './edit.ts';
import { dist, inside, mm, onSegment, round, turn } from './geom.ts';
import type { Plan, Side } from './plan.ts';
import type { HomeDoc, Id, Item, Pt } from './types.ts';

/** A line shown while something is being placed: it lines up with something else. */
export interface Guide {
  a: Pt;
  b: Pt;
}
export interface Snapped {
  x: number;
  z: number;
  guides: Guide[];
}

export interface SnapOptions {
  /** Grid in metres; 0 = free. */
  grid: number;
  /** Start of the wall being drawn: directions of 45 degrees are preferred. */
  from?: Pt;
  /** Corners that move along and must not be snapped to. */
  skip?: readonly Pt[];
}

export function snapPoint(doc: HomeDoc, level: number, x: number, z: number, o: SnapOptions): Snapped {
  const skip = (p: Pt) => o.skip?.some((s) => dist(s[0], s[1], p[0], p[1]) < 0.03) ?? false;
  const walls = doc.walls.filter((w) => w.l === level);
  const ends = [...walls.flatMap((w): Pt[] => [[w.ax, w.az], [w.bx, w.bz]]), ...(o.from ? [o.from] : [])].filter((p) => !skip(p));
  let best: Pt | null = null;
  let d = 0.28;
  for (const p of ends) {
    const e = dist(p[0], p[1], x, z);
    if (e < d) {
      d = e;
      best = p;
    }
  }
  if (best) return { x: best[0], z: best[1], guides: [] };
  let px = o.grid ? round(x, o.grid) : x;
  let pz = o.grid ? round(z, o.grid) : z;
  const guides: Guide[] = [];
  if (o.from) {
    // keep the wall straight: the nearest of eight directions when it is close
    const L = dist(o.from[0], o.from[1], x, z);
    const a = Math.atan2(z - o.from[1], x - o.from[0]);
    const q = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
    if (Math.abs(a - q) < 0.12 && L > 0.1) {
      const len = o.grid ? round(L, o.grid) : L;
      px = o.from[0] + Math.cos(q) * len;
      pz = o.from[1] + Math.sin(q) * len;
    }
  }
  for (const p of ends) {
    if (Math.abs(p[0] - x) < 0.14 && Math.abs(p[0] - px) < 0.3 && (!o.from || Math.abs(o.from[0] - px) > 0.05)) {
      px = p[0];
      guides.push({ a: p, b: [px, z] });
      break;
    }
  }
  for (const p of ends) {
    if (Math.abs(p[1] - z) < 0.14 && Math.abs(p[1] - pz) < 0.3 && (!o.from || Math.abs(o.from[1] - pz) > 0.05)) {
      pz = p[1];
      guides.push({ a: p, b: [x, pz] });
      break;
    }
  }
  for (const w of walls) {
    if (skip([w.ax, w.az]) || skip([w.bx, w.bz])) continue;
    const s = onSegment(w.ax, w.az, w.bx, w.bz, px, pz);
    if (s.d < 0.16 && s.at > 0.05 && s.at < dist(w.ax, w.az, w.bx, w.bz) - 0.05) {
      px = s.x;
      pz = s.z;
      break;
    }
  }
  return { x: mm(px), z: mm(pz), guides: guides.map((g) => ({ a: g.a, b: [g.a[0] === g.b[0] ? px : g.b[0], g.a[1] === g.b[1] ? pz : g.b[1]] as Pt })) };
}

/** The wall side nearest to a point that looks towards it. */
export function wallNear(plan: Plan, x: number, z: number, reach: number): { side: Side; x: number; z: number; d: number; deg: number } | null {
  let best: { side: Side; x: number; z: number; d: number; deg: number } | null = null;
  for (const side of plan.sides) {
    const s = onSegment(side.p0[0], side.p0[1], side.p1[0], side.p1[1], x, z);
    if (s.side < 0 && s.d > 0.12) continue;
    if (s.d > reach || (best && s.d >= best.d)) continue;
    const dx = side.p1[0] - side.p0[0];
    const dz = side.p1[1] - side.p0[1];
    // its front looks along the side's left
    best = { side, x: s.x, z: s.z, d: s.d, deg: (Math.atan2(-dz, dx) * 180) / Math.PI };
  }
  return best;
}

/** Top of the furniture under a point, as a height above the floor; 0 = the floor itself. */
export function surfaceAt(doc: HomeDoc, level: number, x: number, z: number, skip: ReadonlySet<Id>, below = Infinity): number {
  let y = 0;
  for (const i of doc.items) {
    const p = PIECES[i.k]!;
    if (i.l !== level || skip.has(i.id) || p.place === 'ceiling' || p.seats || p.step || p.cat === 'plants' || (p.cat === 'garden' && !p.top) || p.cat === 'light' || p.walk) continue;
    const top = i.y + (p.top ?? p.max[1]) * i.s;
    if (top <= y || top > below || top > 1.9 || !inside(footprint(i), x, z)) continue;
    y = top;
  }
  return mm(y);
}

const norm = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Where a piece lands when it is dragged to (x, z). */
export function snapItem(doc: HomeDoc, plan: Plan, item: Item, x: number, z: number, grid: number): Item & { guides: Guide[] } {
  const p = PIECES[item.k]!;
  const free = { ...item, x: grid ? round(x, grid) : x, z: grid ? round(z, grid) : z, guides: [] as Guide[] };
  const skip = new Set([item.id]);
  if (p.place === 'wall') {
    const w = wallNear(plan, x, z, 1.6);
    if (!w) return { ...free, x: mm(x), z: mm(z) };
    const L = dist(w.side.p0[0], w.side.p0[1], w.side.p1[0], w.side.p1[1]);
    let at = dist(w.side.p0[0], w.side.p0[1], w.x, w.z);
    const wide = sizeOf(item)[0] / 2;
    if (Math.abs(at - L / 2) < 0.12) at = L / 2;
    else if (grid) at = round(at, grid);
    if (L > 2 * wide) at = Math.min(L - wide, Math.max(wide, at));
    const back = p.min[2] * item.s;
    const n = turn(0, 1, w.deg);
    const ux = (w.side.p1[0] - w.side.p0[0]) / L;
    const uz = (w.side.p1[1] - w.side.p0[1]) / L;
    return { ...item, r: mm(norm(w.deg)), x: mm(w.side.p0[0] + ux * at - n[0] * Math.min(0, back)), z: mm(w.side.p0[1] + uz * at - n[1] * Math.min(0, back)), y: item.y, guides: at === L / 2 ? [{ a: w.side.p0, b: w.side.p1 }] : [] };
  }
  if (p.place === 'ceiling') {
    // the middle of the room, one axis at a time
    const r = plan.rooms.find((q) => inside(q.poly, x, z));
    if (r) {
      const xs = r.poly.map((q) => q[0]);
      const zs = r.poly.map((q) => q[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      if (Math.abs(x - cx) < 0.2) free.x = cx;
      if (Math.abs(z - cz) < 0.2) free.z = cz;
    }
    return { ...free, x: mm(free.x), z: mm(free.z) };
  }
  if (p.place === 'top' || p.place === 'any') {
    const y = surfaceAt(doc, item.l, x, z, skip);
    return { ...item, x: mm(x), z: mm(z), y, guides: [] };
  }
  if (p.step) return { ...free, x: mm(free.x), z: mm(free.z) };
  // back against the wall
  const back = -p.min[2] * item.s;
  const near = wallNear(plan, x, z, back + 0.35);
  let out = free;
  if (near && ['plants', 'garden', 'light'].includes(p.cat) === false && !(p.cat === 'dining' && !p.top) && (p.max[0] - p.min[0]) * item.s > 0.3) {
    const wants = Math.abs(norm(near.deg - item.r));
    if (wants < 50 || (p.cat !== 'dining' && !p.seats)) {
      const n = turn(0, 1, near.deg);
      const L = dist(near.side.p0[0], near.side.p0[1], near.side.p1[0], near.side.p1[1]) || 1;
      const ux = (near.side.p1[0] - near.side.p0[0]) / L;
      const uz = (near.side.p1[1] - near.side.p0[1]) / L;
      let at = (x - near.side.p0[0]) * ux + (z - near.side.p0[1]) * uz;
      const wide = sizeOf(item)[0] / 2;
      if (at - wide < 0.2) at = wide;
      else if (L - at - wide < 0.2) at = L - wide;
      else if (grid) at = round(at, grid);
      out = { ...out, r: norm(near.deg), x: near.side.p0[0] + ux * at + n[0] * back, z: near.side.p0[1] + uz * at + n[1] * back };
    }
  }
  // side by side with a neighbour that looks the same way
  const wide = sizeOf(item)[0] / 2;
  for (const o of doc.items) {
    const q = PIECES[o.k]!;
    if (o.id === item.id || o.l !== item.l || q.place !== 'floor' || q.step || q.seats || p.seats || Math.abs(norm(o.r - out.r)) > 1) continue;
    const [lx, lz] = turn(out.x - o.x, out.z - o.z, -o.r);
    const gap = Math.abs(lx) - wide - sizeOf(o)[0] / 2;
    if (Math.abs(gap) > 0.16 || Math.abs(lz + p.min[2] * item.s - q.min[2] * o.s) > 0.25) continue;
    const t = turn(Math.sign(lx) * (wide + sizeOf(o)[0] / 2), q.min[2] * o.s - p.min[2] * item.s, o.r);
    out = { ...out, x: o.x + t[0], z: o.z + t[1], guides: [{ a: [o.x, o.z], b: [o.x + t[0], o.z + t[1]] }] };
    break;
  }
  if (!out.guides.length) {
    for (const o of doc.items) {
      if (o.id === item.id || o.l !== item.l || PIECES[o.k]!.place !== 'floor') continue;
      if (Math.abs(o.x - x) < 0.07 && Math.abs(out.x - free.x) < 1e-6) out = { ...out, x: o.x, guides: [...out.guides, { a: [o.x, o.z], b: [o.x, out.z] }] };
      else if (Math.abs(o.z - z) < 0.07 && Math.abs(out.z - free.z) < 1e-6) out = { ...out, z: o.z, guides: [...out.guides, { a: [o.x, o.z], b: [out.x, o.z] }] };
      if (out.guides.length > 1) break;
    }
  }
  return { ...out, x: mm(out.x), z: mm(out.z), r: mm(out.r), y: 0 };
}

/** Fresh piece ready to be placed at a point. */
export function newItem(k: string, level: number, x: number, z: number, height: number): Item {
  const p = PIECES[k]!;
  return { id: 'new', k, l: level, x, z, y: p.place === 'ceiling' ? height : p.place === 'wall' ? Math.min(p.mount ?? 1.2, Math.max(0, height - (p.max[1] - p.min[1]) - 0.05)) : 0, r: 0, s: 1 };
}
