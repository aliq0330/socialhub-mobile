/** What a finger on the picture touches: a ray against furniture, walls, doors, stairs, roofs and floors. Pure numbers; the renderer only gives the ray. */
import { PIECES } from './catalog.ts';
import { dist, inside, turn } from './geom.ts';
import type { Plan, Room } from './plan.ts';
import { flightOf } from './stairs.ts';
import { elevation, SLAB, type HomeDoc, type Id, type Pt } from './types.ts';

export type V3 = readonly [number, number, number];
export type HitKind = 'item' | 'opening' | 'wall' | 'stair' | 'roof' | 'area' | 'room' | 'ground';
export interface Hit {
  kind: HitKind;
  id: Id | null;
  level: number;
  t: number;
  x: number;
  y: number;
  z: number;
  room?: Room;
  /** Which side of the wall was touched. */
  a?: boolean;
}
export interface PickOptions {
  /** Highest level that is drawn; null = all. */
  level: number | null;
  /** Height of a wall as drawn (walls may be cut down). */
  wallTop?(id: Id, full: number): number;
  /** Only these kinds. */
  only?: readonly HitKind[];
  /** Height of the ground under an outdoor piece. */
  outside(x: number, z: number): number;
}

/** Nearest way into a box, or null. */
function box(o: V3, d: V3, lo: V3, hi: V3): number | null {
  let t0 = 0;
  let t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]!) < 1e-9) {
      if (o[a]! < lo[a]! || o[a]! > hi[a]!) return null;
      continue;
    }
    const u = (lo[a]! - o[a]!) / d[a]!;
    const v = (hi[a]! - o[a]!) / d[a]!;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return null;
  }
  return t0;
}

export function pick(doc: HomeDoc, plans: readonly Plan[], o: V3, d: V3, opt: PickOptions): Hit | null {
  let best: Hit | null = null;
  const wants = (k: HitKind) => !opt.only || opt.only.includes(k);
  const top = opt.level ?? doc.levels.length - 1;
  const take = (kind: HitKind, id: Id | null, level: number, t: number | null, more: Partial<Hit> = {}, favour = 0) => {
    if (t === null || t < 0 || !Number.isFinite(t) || (best && t - favour >= best.t)) return;
    best = { kind, id, level, t, x: o[0] + d[0] * t, y: o[1] + d[1] * t, z: o[2] + d[2] * t, ...more };
  };
  const plane = (y: number): Pt & { t: number } | null => {
    if (Math.abs(d[1]) < 1e-6) return null;
    const t = (y - o[1]) / d[1];
    return t <= 0 ? null : Object.assign([o[0] + d[0] * t, o[2] + d[2] * t] as unknown as Pt, { t });
  };

  for (let l = 0; l <= top; l++) {
    const e = elevation(doc, l);
    const plan = plans[l];
    if (!plan) continue;
    if (d[1] < 0) {
      const p = plane(e);
      if (p) {
        const r = plan.rooms.find((q) => inside(q.poly, p[0], p[1]) && !q.holes.some((h) => inside(h, p[0], p[1])));
        if (r && wants('room')) take('room', r.info?.id ?? null, l, p.t, { room: r });
        for (const a of doc.areas) {
          if (a.l !== l || !wants('area')) continue;
          const q = l === 0 && a.k !== 'terrace' ? plane(0.02) : p;
          if (q && inside(a.pts, q[0], q[1]) && !plan.rooms.some((w) => inside(w.poly, q[0], q[1]))) take('area', a.id, l, q.t, {}, a.k === 'pool' ? 0.6 : 0.02);
        }
      }
    }
    for (const w of doc.walls) {
      if (w.l !== l) continue;
      const L = dist(w.ax, w.az, w.bx, w.bz);
      if (L < 0.01) continue;
      const ux = (w.bx - w.ax) / L;
      const uz = (w.bz - w.az) / L;
      // into the wall's own axes: along, up, across
      const q: V3 = [(o[0] - w.ax) * ux + (o[2] - w.az) * uz, o[1] - (l === 0 && w.k !== 'wall' && w.k !== 'glass' ? 0 : e), -(o[0] - w.ax) * uz + (o[2] - w.az) * ux];
      const v: V3 = [d[0] * ux + d[2] * uz, d[1], -d[0] * uz + d[2] * ux];
      const full = w.h || (w.k === 'wall' || w.k === 'glass' ? doc.levels[l]! : 1.2);
      const h = opt.wallTop ? opt.wallTop(w.id, full) : full;
      const t = box(q, v, [0, 0, -w.t / 2], [L, h, w.t / 2]);
      if (t === null) continue;
      const at = q[0] + v[0] * t;
      const y = q[1] + v[1] * t;
      const hole = doc.openings.find((k) => k.w === w.id && Math.abs(k.at - at) < k.sw / 2 && y > k.y - 0.05 && y < k.y + k.sh);
      if (hole && wants('opening')) take('opening', hole.id, l, t);
      else if (!hole && wants('wall')) take('wall', w.id, l, t, { a: q[2] < 0 });
    }
    if (wants('stair')) for (const s of doc.stairs) {
      if (s.l !== l) continue;
      const f = flightOf(s, doc);
      // the slope as a chain of boxes
      for (let i = 0; i < 6; i++) {
        const a = [f.foot[0] + (f.head[0] - f.foot[0]) * (i / 6), f.foot[1] + (f.head[1] - f.foot[1]) * (i / 6)] as const;
        const b = [f.foot[0] + (f.head[0] - f.foot[0]) * ((i + 1) / 6), f.foot[1] + (f.head[1] - f.foot[1]) * ((i + 1) / 6)] as const;
        const wx = f.dir[0] ? 0 : s.w / 2;
        const wz = f.dir[1] ? 0 : s.w / 2;
        take('stair', s.id, l, box(o, d, [Math.min(a[0], b[0]) - wx, e, Math.min(a[1], b[1]) - wz], [Math.max(a[0], b[0]) + wx, e + (f.climb * (i + 1)) / 6, Math.max(a[1], b[1]) + wz]), {}, 0.05);
      }
    }
    if (wants('roof') && (opt.level === null || l < top)) for (const r of doc.roofs) {
      if (r.l !== l) continue;
      const y = e + doc.levels[l]! + SLAB;
      const span = r.r === 1 ? r.w : r.d;
      take('roof', r.id, l, box(o, d, [r.x - r.w / 2 - r.o, y, r.z - r.d / 2 - r.o], [r.x + r.w / 2 + r.o, y + (Math.tan((r.p * Math.PI) / 180) * span) / 4, r.z + r.d / 2 + r.o]));
    }
  }
  if (wants('item')) for (const i of doc.items) {
    if (i.l > top) continue;
    const p = PIECES[i.k]!;
    if (opt.level !== null && p.place === 'ceiling' && i.l === top) continue;
    const plan = plans[i.l];
    const out = i.l === 0 && !plan?.rooms.some((r) => inside(r.poly, i.x, i.z));
    const e = (out ? opt.outside(i.x, i.z) : elevation(doc, i.l)) + i.y;
    const [ox, oz] = turn(o[0] - i.x, o[2] - i.z, -i.r);
    const [dx, dz] = turn(d[0], d[2], -i.r);
    const k = i.s;
    const m = 0.03; // thin things are easier to touch
    const t = box([ox, o[1] - e, oz], [dx, d[1], dz], [p.min[0] * k - m, p.min[1] * k - (p.step ? 0 : m), p.min[2] * k - m], [p.max[0] * k + m, p.max[1] * k + m, p.max[2] * k + m]);
    // small things in front of or on a big one win; the air of a tree or a lamp's arc does not
    take('item', i.id, i.l, t, {}, p.place === 'top' || p.place === 'any' || p.place === 'wall' ? 0.25 : p.step ? 0.03 : 0.04);
  }
  if (!best && d[1] < 0 && wants('ground')) {
    const g = plane(0);
    if (g && Math.abs(g[0]) <= doc.plot.w / 2 && Math.abs(g[1]) <= doc.plot.d / 2) take('ground', null, 0, g.t);
  }
  return best;
}

/** Where a ray meets the floor of a level: for things carried by the finger. */
export function onFloor(o: V3, d: V3, y: number): Pt | null {
  if (d[1] > -0.02) return null;
  const t = (y - o[1]) / d[1];
  return t > 0 && t < 400 ? [o[0] + d[0] * t, o[2] + d[2] * t] : null;
}
