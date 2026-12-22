import { PIECES } from '../catalog.ts';
import * as E from '../edit.ts';
import { onSegment, turn } from '../geom.ts';
import { normalizeDoc } from '../normalize.ts';
import { planOf, type Plan } from '../plan.ts';
import { newItem, snapItem, surfaceAt } from '../snap.ts';
import { type Area, type Finish, type HomeDoc, type Id, type Pt, type RoofKind, type RoomUse, type Stair, type WallKind } from '../types.ts';

export const f = (s: string, c = '#ffffff'): Finish => ({ s, c });

export interface Look {
  outer: Finish;
  inner: Finish;
  frame: Finish;
  door: Finish;
  entrance: Finish;
}
interface RoomLook {
  floor?: Finish;
  ceil?: Finish;
  wall?: Finish;
}
export type Spot = readonly [k: string, right: number, front: number, turn?: number, more?: Put];
export interface Put {
  y?: number;
  s?: number;
  m?: Record<string, Finish>;
  on?: boolean;
}

/** Writes a finished home the way its owner would build it: walls, openings, furniture. Used by the templates. */
export class Builder {
  doc: HomeDoc;
  private readonly look: Look;
  private plans: (Plan | null)[] = [];

  constructor(base: { w: number; d: number; levels: number[]; height: number; ground: Finish; edge: Finish; top: Finish; over?: number; rim?: number; hour?: number; north?: number }, look: Look) {
    this.look = look;
    this.doc = normalizeDoc({ v: 1, plot: { w: base.w, d: base.d, f: base.ground }, base: base.height, levels: base.levels, shell: { edge: base.edge, top: base.top, over: base.over ?? 0, rim: base.rim ?? 0.15 }, env: { hour: base.hour ?? 16.5, sky: 'clear', north: base.north ?? 45 } })!;
  }

  private plan(l: number): Plan {
    return (this.plans[l] ??= planOf(this.doc, l));
  }
  private change(d: HomeDoc, shape = true): void {
    this.doc = d;
    if (shape) this.plans = [];
  }

  room(l: number, x0: number, z0: number, x1: number, z1: number, use: RoomUse, r: RoomLook = {}): this {
    this.change(E.addRoom(this.doc, l, { x0, z0, x1, z1 }, use, { t: 0.2, h: 0, k: 'wall', fa: this.look.inner, fb: this.look.outer }));
    const last = this.doc.rooms[this.doc.rooms.length - 1]!;
    this.change(E.patch(this.doc, 'rooms', last.id, { ...(r.floor ? { floor: r.floor } : {}), ...(r.ceil ? { ceil: r.ceil } : {}) }));
    if (r.wall) this.later.push([l, last.id, r.wall]);
    return this;
  }
  private readonly later: [number, Id, Finish][] = [];

  /** Call when all walls stand: inner walls and façades get their paint. */
  paint(): this {
    const plans = this.doc.levels.map((_, l) => this.plan(l));
    for (const p of plans) for (const r of p.rooms) this.doc = E.paintRoom(this.doc, p, r, this.later.find(([l, id]) => l === p.level && id === r.info?.id)?.[2] ?? this.look.inner);
    this.change(E.paintOutside(this.doc, plans, this.look.outer));
    return this;
  }

  wall(l: number, ax: number, az: number, bx: number, bz: number, k: WallKind, t: number, h: number, finish: Finish): this {
    this.change(E.addWall(this.doc, l, [ax, az], [bx, bz], { t, h, k, fa: finish, fb: finish }));
    return this;
  }

  /** The inner or outer face of the wall next to a point gets another finish. */
  accent(l: number, x: number, z: number, finish: Finish): this {
    let best: { id: Id; a: boolean; d: number } | null = null;
    for (const s of this.plan(l).sides) {
      const q = onSegment(s.p0[0], s.p0[1], s.p1[0], s.p1[1], x, z);
      if (q.side >= 0 && (!best || q.d < best.d)) best = { id: s.wall.id, a: s.a, d: q.d };
    }
    if (best) this.change(E.patch(this.doc, 'walls', best.id, best.a ? { fa: finish } : { fb: finish }));
    return this;
  }

  /** A door or window in the wall nearest to a point. */
  open(l: number, x: number, z: number, k: string, o: { w?: number; h?: number; y?: number; f?: Finish; flip?: number } = {}): this {
    let best: { id: Id; at: number; d: number } | null = null;
    for (const w of this.doc.walls) {
      if (w.l !== l || (w.k !== 'wall' && w.k !== 'glass')) continue;
      const s = onSegment(w.ax, w.az, w.bx, w.bz, x, z);
      if (!best || s.d < best.d) best = { id: w.id, at: s.at, d: s.d };
    }
    const finish = o.f ?? (k === 'entrance' ? this.look.entrance : k.startsWith('door') && !k.includes('glass') && k !== 'doordouble' ? this.look.door : k === 'garage' ? this.look.entrance : this.look.frame);
    const r = E.addOpening(this.doc, best!.id, k, best!.at, finish);
    if (!r.id) throw new Error(`no room for ${k} at ${l}/${x}/${z}`);
    this.change(E.setOpening(r.doc, r.id, { at: best!.at, ...(o.w ? { sw: o.w } : {}), ...(o.h ? { sh: o.h } : {}), ...(o.y !== undefined ? { y: o.y } : {}), ...(o.flip ? { flip: o.flip } : {}) }));
    return this;
  }

  /** Furniture: stands where it is put; things for tables land on the table, lamps under the ceiling, pictures on the next wall. */
  put(k: string, l: number, x: number, z: number, r = 0, o: Put = {}): this {
    const piece = PIECES[k]!;
    const fresh = { ...newItem(k, l, x, z, this.doc.levels[l]!), r, s: o.s ?? 1 };
    const hung = piece.place === 'wall' ? snapItem(this.doc, this.plan(l), fresh, x, z, 0) : fresh;
    const y = piece.place === 'top' || piece.place === 'any' ? surfaceAt(this.doc, l, x, z, new Set()) : fresh.y;
    this.change(E.addItem(this.doc, { k, l, x: hung.x, z: hung.z, r: hung.r, s: fresh.s, y: o.y ?? y, ...(o.m ? { m: o.m } : {}), ...(o.on !== undefined ? { on: o.on } : {}) }).doc, false);
    return this;
  }

  /** Several copies in a row. */
  row(k: string, l: number, from: Pt, to: Pt, n: number, r = 0, o: Put = {}): this {
    for (let i = 0; i < n; i++) this.put(k, l, from[0] + ((to[0] - from[0]) * i) / Math.max(1, n - 1), from[1] + ((to[1] - from[1]) * i) / Math.max(1, n - 1), r, o);
    return this;
  }

  /** Pieces around a middle point, all turned together: [piece, right, front, turn, more]. */
  set(l: number, x: number, z: number, deg: number, list: readonly Spot[]): this {
    for (const [k, dx, dz, r = 0, o] of list) {
      const q = turn(dx, dz, deg);
      this.put(k, l, x + q[0], z + q[1], r + deg, o);
    }
    return this;
  }

  /** Units side by side with their backs in line. (x, z) is the back corner where the row starts, `deg` where they look. */
  line(l: number, x: number, z: number, deg: number, keys: readonly string[], o: Put = {}): this {
    let along = 0;
    for (const k of keys) {
      const p = PIECES[k]!;
      const q = turn(along - p.min[0], -p.min[2] + 0.005, deg);
      this.put(k, l, x + q[0], z + q[1], deg, o);
      along += p.max[0] - p.min[0];
    }
    return this;
  }

  area(l: number, k: Area['k'], x0: number, z0: number, x1: number, z1: number, finish: Finish, rail?: Area['rail']): this {
    const r = E.addArea(this.doc, l, k, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], finish);
    this.change(r.id && rail ? E.patch(r.doc, 'areas', r.id, { rail }) : r.doc);
    return this;
  }
  stair(l: number, x: number, z: number, r: number, o: Partial<Stair> = {}): this {
    const s = E.addStair(this.doc, l, x, z, r);
    this.change(E.patch(s.doc, 'stairs', s.id!, o));
    return this;
  }
  roof(k: RoofKind, finish: Finish, pitch: number, over = 0.5): this {
    this.change(E.autoRoof(this.doc, k, finish, pitch, over));
    return this;
  }
  done(): HomeDoc {
    return normalizeDoc(JSON.parse(JSON.stringify(this.doc)))!;
  }
}
