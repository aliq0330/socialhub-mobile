/**
 * Every change to a home: pure functions from a document to a new one. A change that cannot be made gives back the same document, so callers can compare
 * with `===`. Parts that did not change keep their identity: undo is a list of documents, and the renderer rebuilds only what is new.
 */
import { PIECES, pieceOf, sizeOf } from './catalog.ts';
import { boundsOf, clamp, dist, mm, onSegment, overlap, turn, type Rect } from './geom.ts';
import { openingOf } from './openings.ts';
import { joinWalls, planOf, type Plan, type Room } from './plan.ts';
import { flightOf } from './stairs.ts';
import { LIMITS, PARTS, newId, type Area, type Finish, type HomeDoc, type Id, type Item, type Opening, type Part, type Pt, type Roof, type RoofKind, type RoomInfo, type RoomUse, type Stair, type Wall } from './types.ts';

const EPS = 0.03;
type Entity = { id: Id };
const at = (ax: number, az: number, bx: number, bz: number) => dist(ax, az, bx, bz) < EPS;

export function findPart(doc: HomeDoc, id: Id): { part: Part; value: Entity } | null {
  for (const part of PARTS) {
    const value = (doc[part] as Entity[]).find((e) => e.id === id);
    if (value) return { part, value };
  }
  return null;
}

const room = (doc: HomeDoc, part: Part, extra = 1): boolean => (doc[part] as Entity[]).length + extra <= LIMITS[part];
const inPlot = (doc: HomeDoc, x: number, z: number): Pt => [mm(clamp(x, -doc.plot.w / 2, doc.plot.w / 2)), mm(clamp(z, -doc.plot.d / 2, doc.plot.d / 2))];

/** Changes fields of one part. */
export function patch<P extends Part>(doc: HomeDoc, part: P, id: Id, change: Partial<HomeDoc[P][number]>): HomeDoc {
  const list = doc[part] as Entity[];
  if (!list.some((e) => e.id === id)) return doc;
  return { ...doc, [part]: list.map((e) => (e.id === id ? { ...e, ...change } : e)) };
}

/** Takes parts away; the doors and windows of a wall go with it. */
export function remove(doc: HomeDoc, ids: readonly Id[]): HomeDoc {
  const gone = new Set(ids);
  const next = { ...doc };
  let changed = false;
  for (const part of PARTS) {
    const list = doc[part] as Entity[];
    const left = list.filter((e) => !gone.has(e.id) && !(part === 'openings' && gone.has((e as Opening).w)));
    if (left.length !== list.length) {
      (next[part] as Entity[]) = left;
      changed = true;
    }
  }
  return changed ? next : doc;
}

// ---- walls -----------------------------------------------------------------------------------------------------------

export interface WallStyle {
  t: number;
  h: number;
  k: Wall['k'];
  fa: Finish;
  fb: Finish;
}

/** Draws a wall. Pieces that already have a wall under them are left out. */
export function addWall(doc: HomeDoc, l: number, a: Pt, b: Pt, style: WallStyle): HomeDoc {
  const p = inPlot(doc, a[0], a[1]);
  const q = inPlot(doc, b[0], b[1]);
  const L = dist(p[0], p[1], q[0], q[1]);
  if (L < 0.2) return doc;
  const covered: [number, number][] = [];
  for (const w of doc.walls) {
    if (w.l !== l) continue;
    const s = onSegment(p[0], p[1], q[0], q[1], w.ax, w.az);
    const e = onSegment(p[0], p[1], q[0], q[1], w.bx, w.bz);
    const across = Math.abs(((w.bx - w.ax) * (q[1] - p[1]) - (w.bz - w.az) * (q[0] - p[0])) / (L * (dist(w.ax, w.az, w.bx, w.bz) || 1)));
    const off = Math.abs(((w.ax - p[0]) * (q[1] - p[1]) - (w.az - p[1]) * (q[0] - p[0])) / L);
    if (across < 0.01 && off < EPS && Math.abs(s.at - e.at) > EPS) covered.push([Math.min(s.at, e.at), Math.max(s.at, e.at)]);
  }
  covered.sort((x, y) => x[0] - y[0]);
  const free: [number, number][] = [];
  let from = 0;
  for (const [s, e] of covered) {
    if (s - from > 0.1) free.push([from, s]);
    from = Math.max(from, e);
  }
  if (L - from > 0.1) free.push([from, L]);
  if (free.length === 0 || !room(doc, 'walls', free.length)) return doc;
  const pt = (d: number) => [mm(p[0] + ((q[0] - p[0]) * d) / L), mm(p[1] + ((q[1] - p[1]) * d) / L)] as const;
  return { ...doc, walls: [...doc.walls, ...free.map(([s, e]): Wall => ({ id: newId(), l, ax: pt(s)[0], az: pt(s)[1], bx: pt(e)[0], bz: pt(e)[1], ...style }))] };
}

/** The usual floor and light of a room by its use. */
export function roomDefaults(use: RoomUse): Pick<RoomInfo, 'floor' | 'ceil'> {
  const floor: Partial<Record<RoomUse, Finish>> = {
    bathroom: { s: 'bigtiles', c: '#ffffff' },
    kitchen: { s: 'oak', c: '#ffffff' },
    garage: { s: 'concrete', c: '#ffffff' },
    laundry: { s: 'tilesquare', c: '#ffffff' },
    gym: { s: 'planksdark', c: '#ffffff' },
    cinema: { s: 'carpet', c: '#5b5f66' },
    gaming: { s: 'carpet', c: '#7b7f86' },
    hall: { s: 'marblebeige', c: '#ffffff' },
    bedroom: { s: 'herringbone', c: '#ffffff' },
  };
  return { floor: floor[use] ?? { s: 'oak', c: '#ffffff' }, ceil: { s: 'paint', c: '#fbfaf7' } };
}

export function addRoom(doc: HomeDoc, l: number, r: Rect, use: RoomUse, style: WallStyle): HomeDoc {
  if (r.x1 - r.x0 < 1 || r.z1 - r.z0 < 1) return doc;
  // walked so that side A looks into the room
  const c: Pt[] = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
  let next = doc;
  for (let i = 0; i < 4; i++) next = addWall(next, l, c[i]!, c[(i + 1) % 4]!, style);
  const x = mm((r.x0 + r.x1) / 2);
  const z = mm((r.z0 + r.z1) / 2);
  if (next === doc || !room(next, 'rooms')) return next;
  return { ...next, rooms: [...next.rooms, { id: newId(), l, x, z, use, ...roomDefaults(use) }] };
}

/** Moves a corner: every wall that ends there follows. */
export function moveCorner(doc: HomeDoc, l: number, from: Pt, to: Pt): HomeDoc {
  const [x, z] = inPlot(doc, to[0], to[1]);
  let hit = false;
  const walls = doc.walls.map((w) => {
    if (w.l !== l) return w;
    const a = at(w.ax, w.az, from[0], from[1]);
    const b = at(w.bx, w.bz, from[0], from[1]);
    if (!a && !b) return w;
    hit = true;
    return { ...w, ...(a ? { ax: x, az: z } : {}), ...(b ? { bx: x, bz: z } : {}) };
  });
  return hit && walls.every((w) => dist(w.ax, w.az, w.bx, w.bz) > 0.15) ? refit({ ...doc, walls }) : doc;
}

/** Moves a wall sideways; the walls that end on it grow or shrink with it, so the rooms stay closed. */
export function moveWall(doc: HomeDoc, id: Id, dx: number, dz: number): HomeDoc {
  const w = doc.walls.find((v) => v.id === id);
  if (!w) return doc;
  const L = dist(w.ax, w.az, w.bx, w.bz);
  const nx = -(w.bz - w.az) / L;
  const nz = (w.bx - w.ax) / L;
  const k = dx * nx + dz * nz;
  const sx = nx * k;
  const sz = nz * k;
  const inline = (v: Wall) => Math.abs((v.bx - v.ax) * nx + (v.bz - v.az) * nz) < EPS && Math.abs((v.ax - w.ax) * nx + (v.az - w.az) * nz) < EPS;
  // walls in one line that touch move together
  const group = new Set<Wall>([w]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const v of doc.walls) {
      if (v.l !== w.l || group.has(v) || !inline(v)) continue;
      if ([...group].some((g) => at(g.ax, g.az, v.ax, v.az) || at(g.ax, g.az, v.bx, v.bz) || at(g.bx, g.bz, v.ax, v.az) || at(g.bx, g.bz, v.bx, v.bz))) {
        group.add(v);
        grown = true;
      }
    }
  }
  const on = (x: number, z: number) => [...group].some((g) => onSegment(g.ax, g.az, g.bx, g.bz, x, z).d < EPS);
  const go = (x: number, z: number) => inPlot(doc, x + sx, z + sz);
  const walls = doc.walls.map((v) => {
    if (v.l !== w.l) return v;
    const a = group.has(v) || on(v.ax, v.az);
    const b = group.has(v) || on(v.bx, v.bz);
    if (!a && !b) return v;
    const p = a ? go(v.ax, v.az) : ([v.ax, v.az] as const);
    const q = b ? go(v.bx, v.bz) : ([v.bx, v.bz] as const);
    return { ...v, ax: p[0], az: p[1], bx: q[0], bz: q[1] };
  });
  return walls.every((v) => dist(v.ax, v.az, v.bx, v.bz) > 0.15) ? refit({ ...doc, walls }) : doc;
}

/** Keeps doors and windows inside their walls after a wall changed; those that no longer fit are taken away. */
export function refit(doc: HomeDoc): HomeDoc {
  let changed = false;
  const openings: Opening[] = [];
  for (const o of doc.openings) {
    const span = openingSpan(doc, o.w, o.sw, o.at, o.id);
    if (span === null) {
      changed = true;
      continue;
    }
    if (Math.abs(span - o.at) > 1e-6) changed = true;
    openings.push(Math.abs(span - o.at) > 1e-6 ? { ...o, at: span } : o);
  }
  return changed ? { ...doc, openings } : doc;
}

// ---- doors and windows -------------------------------------------------------------------------------------------------

/** The place nearest to `want` where an opening of this width fits: clear of corners, of walls that meet here and of other openings. */
export function openingSpan(doc: HomeDoc, wallId: Id, width: number, want: number, self?: Id): number | null {
  const w = doc.walls.find((v) => v.id === wallId);
  if (!w || (w.k !== 'wall' && w.k !== 'glass')) return null;
  const { sides } = joinWalls(doc.walls.filter((v) => v.l === w.l && (v.k === 'wall' || v.k === 'glass')));
  const half = width / 2 + 0.03;
  let best: number | null = null;
  const pieces = new Map<string, [number, number]>();
  for (const s of sides) {
    if (s.wall !== w) continue;
    const key = s.from < s.to ? `${s.from}-${s.to}` : `${s.to}-${s.from}`;
    const lo = Math.min(s.s0, s.s1);
    const hi = Math.max(s.s0, s.s1);
    const p = pieces.get(key);
    pieces.set(key, p ? [Math.max(p[0], lo), Math.min(p[1], hi)] : [lo, hi]);
  }
  const taken = doc.openings.filter((o) => o.w === wallId && o.id !== self).map((o): [number, number] => [o.at - o.sw / 2, o.at + o.sw / 2]);
  for (const [lo, hi] of pieces.values()) {
    let gaps: [number, number][] = [[lo, hi]];
    for (const [a, b] of taken) gaps = gaps.flatMap(([s, e]): [number, number][] => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]]));
    for (const [s, e] of gaps) {
      if (e - s < 2 * half) continue;
      const c = clamp(want, s + half, e - half);
      if (best === null || Math.abs(c - want) < Math.abs(best - want)) best = c;
    }
  }
  return best === null ? null : mm(best);
}

export function addOpening(doc: HomeDoc, wallId: Id, k: string, want: number, f: Finish): { doc: HomeDoc; id: Id | null } {
  const d = openingOf({ k });
  const w = doc.walls.find((v) => v.id === wallId);
  if (!w || !room(doc, 'openings')) return { doc, id: null };
  const high = w.h || doc.levels[w.l]!;
  let sw = d.w;
  let spot = openingSpan(doc, wallId, sw, want);
  while (spot === null && sw > d.min[0] + 1e-6) {
    sw = Math.max(d.min[0], sw - 0.1);
    spot = openingSpan(doc, wallId, sw, want);
  }
  if (spot === null || d.min[1] + d.y > high - 0.05) return { doc, id: null };
  const id = newId();
  const o: Opening = { id, w: wallId, at: spot, k, sw: mm(sw), sh: mm(Math.min(d.h, high - d.y - 0.05)), y: d.y, f };
  return { doc: { ...doc, openings: [...doc.openings, o] }, id };
}

/** Moves or resizes an opening within its limits. */
export function setOpening(doc: HomeDoc, id: Id, change: Partial<Pick<Opening, 'at' | 'sw' | 'sh' | 'y' | 'f' | 'flip' | 'k' | 'w'>>): HomeDoc {
  const o = doc.openings.find((v) => v.id === id);
  if (!o) return doc;
  const n = { ...o, ...change };
  const d = openingOf(n);
  const w = doc.walls.find((v) => v.id === n.w);
  if (!w) return doc;
  const high = w.h || doc.levels[w.l]!;
  n.sw = mm(clamp(n.sw, d.min[0], d.max[0]));
  n.y = d.y === 0 ? 0 : mm(clamp(n.y, 0, high - d.min[1] - 0.05));
  n.sh = mm(clamp(n.sh, d.min[1], Math.min(d.max[1], high - n.y - 0.05)));
  const spot = openingSpan(doc, n.w, n.sw, n.at, id);
  if (spot === null) return doc;
  n.at = spot;
  return { ...doc, openings: doc.openings.map((v) => (v.id === id ? n : v)) };
}

// ---- rooms ---------------------------------------------------------------------------------------------------------------

/** Names a room or changes its floor or ceiling; a room nobody described yet gets its record now. */
export function setRoom(doc: HomeDoc, r: Room, change: Partial<Omit<RoomInfo, 'id' | 'l' | 'x' | 'z'>>): HomeDoc {
  if (r.info) return patch(doc, 'rooms', r.info.id, change);
  if (!room(doc, 'rooms')) return doc;
  const use = change.use ?? 'room';
  return { ...doc, rooms: [...doc.rooms, { id: newId(), l: r.level, x: mm(r.mid[0]), z: mm(r.mid[1]), use, ...roomDefaults(use), ...change }] };
}

/** Paints the walls of a room on the inside. */
export function paintRoom(doc: HomeDoc, plan: Plan, r: Room, f: Finish): HomeDoc {
  const paint = new Map<Id, { fa?: Finish; fb?: Finish }>();
  plan.sides.forEach((s) => {
    if (s.room < 0 || plan.rooms[s.room] !== r || s.wall.k !== 'wall') return;
    paint.set(s.wall.id, { ...paint.get(s.wall.id), ...(s.a ? { fa: f } : { fb: f }) });
  });
  return paint.size ? { ...doc, walls: doc.walls.map((w) => (paint.has(w.id) ? { ...w, ...paint.get(w.id) } : w)) } : doc;
}

/** Paints the outside of the house. */
export function paintOutside(doc: HomeDoc, plans: readonly Plan[], f: Finish): HomeDoc {
  const paint = new Map<Id, { fa?: Finish; fb?: Finish }>();
  for (const p of plans) for (const s of p.sides) if (s.room < 0 && s.wall.k === 'wall') paint.set(s.wall.id, { ...paint.get(s.wall.id), ...(s.a ? { fa: f } : { fb: f }) });
  return paint.size ? { ...doc, walls: doc.walls.map((w) => (paint.has(w.id) ? { ...w, ...paint.get(w.id) } : w)) } : doc;
}

// ---- levels ----------------------------------------------------------------------------------------------------------------

export function addLevel(doc: HomeDoc, height = 2.8, copyWalls = false): HomeDoc {
  if (doc.levels.length >= LIMITS.levels) return doc;
  const top = doc.levels.length - 1;
  const l = top + 1;
  let next: HomeDoc = { ...doc, levels: [...doc.levels, height], roofs: doc.roofs.map((r) => (r.l === top ? { ...r, l } : r)) };
  if (copyWalls) {
    const plan = planOf(doc, top);
    const outer = new Set(plan.sides.filter((s) => s.room < 0).map((s) => s.wall.id));
    const walls = doc.walls.filter((w) => w.l === top && outer.has(w.id));
    if (doc.walls.length + walls.length <= LIMITS.walls) next = { ...next, walls: [...doc.walls, ...walls.map((w) => ({ ...w, id: newId(), l }))] };
  }
  return next;
}

export function removeLevel(doc: HomeDoc, l: number): HomeDoc {
  if (doc.levels.length < 2 || !doc.levels[l]) return doc;
  const gone = new Set(doc.walls.filter((w) => w.l === l).map((w) => w.id));
  const down = <T extends { l: number }>(list: T[]): T[] => list.filter((e) => e.l !== l).map((e) => (e.l > l ? { ...e, l: e.l - 1 } : e));
  const levels = doc.levels.filter((_, i) => i !== l);
  return {
    ...doc,
    levels,
    walls: down(doc.walls),
    openings: doc.openings.filter((o) => !gone.has(o.w)),
    rooms: down(doc.rooms),
    areas: down(doc.areas),
    stairs: down(doc.stairs.filter((s) => s.l !== l - 1 || l < levels.length)).filter((s) => s.l < levels.length - 1),
    roofs: doc.roofs.map((r) => (r.l >= l ? { ...r, l: Math.max(0, r.l - 1) } : r)),
    items: down(doc.items),
  };
}

// ---- grounds, stairs, roofs -------------------------------------------------------------------------------------------------

export function addArea(doc: HomeDoc, l: number, k: Area['k'], pts: readonly Pt[], f: Finish): { doc: HomeDoc; id: Id | null } {
  if (pts.length < 3 || !room(doc, 'areas')) return { doc, id: null };
  const id = newId();
  const area: Area = { id, l, k, pts: pts.map((p) => inPlot(doc, p[0], p[1])), f, ...(l > 0 ? { rail: 'glass' as const } : {}) };
  return { doc: { ...doc, areas: [...doc.areas, area] }, id };
}

export function addStair(doc: HomeDoc, l: number, x: number, z: number, r = 0): { doc: HomeDoc; id: Id | null } {
  if (l >= doc.levels.length - 1 || !room(doc, 'stairs')) return { doc, id: null };
  const id = newId();
  const s: Stair = { id, l, x: mm(x), z: mm(z), r, w: 1, k: 'floating', f: { s: 'oak', c: '#ffffff' }, rail: 'glass' };
  return { doc: { ...doc, stairs: [...doc.stairs, keepStair(doc, s)] }, id };
}

const keepStair = (doc: HomeDoc, s: Stair): Stair => {
  const b = flightOf(s, doc).rect;
  const w = (b.x1 - b.x0) / 2;
  const d = (b.z1 - b.z0) / 2;
  return { ...s, x: mm(clamp(s.x, w - doc.plot.w / 2, doc.plot.w / 2 - w)), z: mm(clamp(s.z, d - doc.plot.d / 2, doc.plot.d / 2 - d)) };
};

/** Puts pitched roofs over the top level: one per wing of the house (largest rectangles first). `flat` takes them away. */
export function autoRoof(doc: HomeDoc, kind: RoofKind | 'flat', f: Finish, pitch = 32, over = 0.45): HomeDoc {
  const roofs: Roof[] = [];
  if (kind !== 'flat') {
    doc.levels.forEach((_, l) => {
      const above = l + 1 < doc.levels.length ? planOf(doc, l + 1).outlines : [];
      for (const o of planOf(doc, l).outlines) {
        for (const r of wings(o, above)) {
          const w = r.x1 - r.x0;
          const d = r.z1 - r.z0;
          roofs.push({ id: newId(), l, x: mm((r.x0 + r.x1) / 2), z: mm((r.z0 + r.z1) / 2), w: mm(w), d: mm(d), k: kind, p: pitch, o: over, r: d > w ? 1 : 0, f });
        }
      }
    });
  }
  return { ...doc, roofs: roofs.slice(0, LIMITS.roofs) };
}

/** Cuts an outline into rectangles, the biggest first; parts under another storey are left out. */
export function wings(outline: readonly Pt[], above: readonly (readonly Pt[])[] = []): Rect[] {
  const xs = cuts([...outline.map((p) => p[0]), ...above.flat().map((p) => p[0])], boundsOf(outline).x0, boundsOf(outline).x1);
  const zs = cuts([...outline.map((p) => p[1]), ...above.flat().map((p) => p[1])], boundsOf(outline).z0, boundsOf(outline).z1);
  const free = xs.slice(1).map((x1, i) => zs.slice(1).map((z1, j) => {
    const x = (xs[i]! + x1) / 2;
    const z = (zs[j]! + z1) / 2;
    return hit(outline, x, z) && !above.some((a) => hit(a, x, z));
  }));
  const out: Rect[] = [];
  for (let round = 0; round < 8; round++) {
    let best: [number, number, number, number, number] | null = null;
    for (let i = 0; i < free.length; i++) for (let j = 0; j < zs.length - 1; j++) {
      let tall = zs.length;
      for (let k = i; k < free.length && free[k]![j]; k++) {
        let n = 0;
        while (n < tall && free[k]![j + n]) n++;
        tall = Math.min(tall, n);
        const a = (xs[k + 1]! - xs[i]!) * (zs[j + tall]! - zs[j]!);
        if (!best || a > best[0] + 1e-6) best = [a, i, j, k, tall];
      }
    }
    if (!best || best[0] < 1.5) break;
    const [, i, j, k, tall] = best;
    out.push({ x0: xs[i]!, x1: xs[k + 1]!, z0: zs[j]!, z1: zs[j + tall]! });
    for (let a = i; a <= k; a++) for (let b = j; b < j + tall; b++) free[a]![b] = false;
  }
  return out;
}
const cuts = (v: number[], lo: number, hi: number): number[] => {
  const s = [...v, lo, hi].filter((x) => x >= lo - 1e-6 && x <= hi + 1e-6).sort((a, b) => a - b);
  return s.filter((x, i) => i === 0 || x - s[i - 1]! > 0.02);
};
const hit = (p: readonly Pt[], x: number, z: number): boolean => {
  let h = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i]![1] > z !== p[j]![1] > z && x < ((p[j]![0] - p[i]![0]) * (z - p[i]![1])) / (p[j]![1] - p[i]![1]) + p[i]![0]) h = !h;
  return h;
};

// ---- furniture ----------------------------------------------------------------------------------------------------------------

/** Footprint on the floor. */
export function footprint(i: Pick<Item, 'k' | 'x' | 'z' | 'r' | 's'>, grow = 0): Pt[] {
  const p = PIECES[i.k]!;
  const g = grow;
  return ([[p.min[0], p.max[2]], [p.max[0], p.max[2]], [p.max[0], p.min[2]], [p.min[0], p.min[2]]] as const).map(([x, z]) => {
    const q = turn(x * i.s + Math.sign(x) * g, z * i.s + Math.sign(z) * g, i.r);
    return [i.x + q[0], i.z + q[1]] as Pt;
  });
}

export function addItem(doc: HomeDoc, item: Omit<Item, 'id'>): { doc: HomeDoc; id: Id | null } {
  if (!PIECES[item.k] || !room(doc, 'items')) return { doc, id: null };
  const id = newId();
  const [x, z] = inPlot(doc, item.x, item.z);
  return { doc: { ...doc, items: [...doc.items, { ...item, id, x, z, y: mm(item.y), r: mm(item.r) }] }, id };
}

/** The smaller things that stand on a piece: they travel with it. */
export function standingOn(doc: HomeDoc, id: Id): Item[] {
  const base = doc.items.find((i) => i.id === id);
  const p = base && pieceOf(base.k);
  if (!base || !p || p.place === 'wall' || p.place === 'ceiling' || p.step) return [];
  const f = footprint(base);
  return doc.items.filter((i) => i.id !== id && i.l === base.l && i.y > base.y + 0.1 && i.y < base.y + p.max[1] * base.s + 0.05 && ['top', 'any'].includes(PIECES[i.k]!.place) && hit(f, i.x, i.z));
}

/** Ids of a selection and of everything that stands on it. */
export function withLoad(doc: HomeDoc, ids: readonly Id[]): Id[] {
  return [...new Set(ids.flatMap((id) => [id, ...standingOn(doc, id).map((i) => i.id)]))];
}

/** Moves parts of any kind. Walls keep their corners together only through `moveWall`; here they move as they are. */
export function move(doc: HomeDoc, ids: readonly Id[], dx: number, dz: number, dy = 0): HomeDoc {
  const on = new Set(ids);
  const go = (x: number, z: number) => inPlot(doc, x + dx, z + dz);
  const map = <T extends Entity>(list: T[], fn: (e: T) => T): T[] => (list.some((e) => on.has(e.id)) ? list.map((e) => (on.has(e.id) ? fn(e) : e)) : list);
  return {
    ...doc,
    walls: map(doc.walls, (w) => ({ ...w, ax: go(w.ax, w.az)[0], az: go(w.ax, w.az)[1], bx: go(w.bx, w.bz)[0], bz: go(w.bx, w.bz)[1] })),
    areas: map(doc.areas, (a) => ({ ...a, pts: a.pts.map((p) => go(p[0], p[1])) })),
    stairs: map(doc.stairs, (s) => keepStair(doc, { ...s, x: s.x + dx, z: s.z + dz })),
    roofs: map(doc.roofs, (r) => ({ ...r, x: go(r.x, r.z)[0], z: go(r.x, r.z)[1] })),
    items: map(doc.items, (i) => ({ ...i, x: go(i.x, i.z)[0], z: go(i.x, i.z)[1], y: mm(clamp(i.y + dy, -1, 6)) })),
  };
}

/** Turns furniture around the middle of the selection (degrees); stairs and areas turn by quarters. */
export function rotate(doc: HomeDoc, ids: readonly Id[], deg: number): HomeDoc {
  const on = new Set(ids);
  const items = doc.items.filter((i) => on.has(i.id));
  const loaded = items.length > 1 && items.slice(1).every((i) => standingOn(doc, items[0]!.id).includes(i));
  const pivot: Pt = loaded ? [items[0]!.x, items[0]!.z] : items.length ? [(boundsOf(items.map((i): Pt => [i.x, i.z])).x0 + boundsOf(items.map((i): Pt => [i.x, i.z])).x1) / 2, (boundsOf(items.map((i): Pt => [i.x, i.z])).z0 + boundsOf(items.map((i): Pt => [i.x, i.z])).z1) / 2] : [0, 0];
  const about = (x: number, z: number, p: Pt): Pt => {
    const q = turn(x - p[0], z - p[1], deg);
    return inPlot(doc, p[0] + q[0], p[1] + q[1]);
  };
  return {
    ...doc,
    items: items.length ? doc.items.map((i) => (on.has(i.id) ? { ...i, x: about(i.x, i.z, pivot)[0], z: about(i.x, i.z, pivot)[1], r: mm((((i.r + deg) % 360) + 540) % 360 - 180) } : i)) : doc.items,
    stairs: doc.stairs.some((s) => on.has(s.id)) ? doc.stairs.map((s) => (on.has(s.id) ? keepStair(doc, { ...s, r: (s.r + Math.sign(deg) + 4) % 4 }) : s)) : doc.stairs,
    areas: doc.areas.some((a) => on.has(a.id)) ? doc.areas.map((a) => {
      if (!on.has(a.id)) return a;
      const b = boundsOf(a.pts);
      return { ...a, pts: a.pts.map((p) => about(p[0], p[1], [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2])) };
    }) : doc.areas,
    roofs: doc.roofs.some((r) => on.has(r.id)) ? doc.roofs.map((r) => (on.has(r.id) ? { ...r, r: 1 - r.r } : r)) : doc.roofs,
  };
}

/** Copies parts beside the originals; the copies are the new selection. */
export function duplicate(doc: HomeDoc, ids: readonly Id[]): { doc: HomeDoc; ids: Id[] } {
  const on = new Set(ids);
  const made: Id[] = [];
  const items = doc.items.filter((i) => on.has(i.id));
  const copy = <T extends Entity>(e: T): T => {
    const id = newId();
    made.push(id);
    return { ...e, id };
  };
  let next = doc;
  if (items.length && room(doc, 'items', items.length)) {
    const first = items[0]!;
    const w = sizeOf(first)[0] + 0.02;
    const [dx, dz] = items.length === 1 ? turn(w, 0, first.r) : [0.5, 0.5];
    const all = items.flatMap((i) => [i, ...(items.length === 1 ? standingOn(doc, i.id) : [])]);
    if (room(doc, 'items', all.length)) next = { ...next, items: [...next.items, ...all.map((i) => ({ ...copy(i), x: inPlot(doc, i.x + dx, 0)[0], z: inPlot(doc, 0, i.z + dz)[1] }))] };
  }
  const areas = doc.areas.filter((a) => on.has(a.id));
  if (areas.length && room(doc, 'areas', areas.length)) next = { ...next, areas: [...next.areas, ...areas.map((a) => ({ ...copy(a), pts: a.pts.map((p) => inPlot(doc, p[0] + 1, p[1] + 1)) }))] };
  const roofs = doc.roofs.filter((r) => on.has(r.id));
  if (roofs.length && room(doc, 'roofs', roofs.length)) next = { ...next, roofs: [...next.roofs, ...roofs.map((r) => ({ ...copy(r), x: r.x + 1, z: r.z + 1 }))] };
  const opens = doc.openings.filter((o) => on.has(o.id));
  for (const o of opens) {
    const spot = room(next, 'openings') ? openingSpan(next, o.w, o.sw, o.at + o.sw + 0.3) : null;
    if (spot !== null) next = { ...next, openings: [...next.openings, { ...copy(o), at: spot }] };
  }
  return made.length ? { doc: next, ids: made } : { doc, ids: [...ids] };
}

export function setItemFinish(doc: HomeDoc, ids: readonly Id[], slot: string, f: Finish): HomeDoc {
  const on = new Set(ids);
  return { ...doc, items: doc.items.map((i) => (on.has(i.id) && PIECES[i.k]!.slots[slot] ? { ...i, m: { ...i.m, [slot]: f } } : i)) };
}

/** Does it stand inside another solid piece? Only a hint for the owner: things may overlap. */
export function collides(doc: HomeDoc, item: Item): boolean {
  const p = PIECES[item.k]!;
  if (p.step) return false;
  const f = footprint(item);
  const lo = item.y + p.min[1] * item.s;
  const hi = item.y + p.max[1] * item.s;
  return doc.items.some((o) => {
    const q = PIECES[o.k]!;
    if (o.id === item.id || o.l !== item.l || q.step) return false;
    if (o.y + q.min[1] * o.s >= hi - 0.03 || o.y + q.max[1] * o.s <= lo + 0.03) return false;
    if (standingOn(doc, o.id).some((s) => s.id === item.id) || standingOn(doc, item.id).some((s) => s.id === o.id)) return false;
    return overlap(f, footprint(o), 0.04);
  });
}

export function setPlot(doc: HomeDoc, change: Partial<HomeDoc['plot']>): HomeDoc {
  const plot = { ...doc.plot, ...change };
  plot.w = mm(clamp(plot.w, LIMITS.plotMin, LIMITS.plotMax));
  plot.d = mm(clamp(plot.d, LIMITS.plotMin, LIMITS.plotMax));
  // never smaller than what stands on it
  const all: Pt[] = [...doc.walls.flatMap((w): Pt[] => [[w.ax, w.az], [w.bx, w.bz]]), ...doc.areas.flatMap((a) => a.pts), ...doc.items.map((i): Pt => [i.x, i.z])];
  if (all.length) {
    const b = boundsOf(all);
    plot.w = Math.max(plot.w, mm(2 * Math.max(-b.x0, b.x1)));
    plot.d = Math.max(plot.d, mm(2 * Math.max(-b.z0, b.z1)));
  }
  return { ...doc, plot };
}
