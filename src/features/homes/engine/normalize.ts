/** Reads a home from outside (server, file, older version) and gives back one that every part of the engine can trust, or null when it is no home at all. */
import { PIECES } from './catalog.ts';
import { FINISHES } from './finishes.ts';
import { clamp, dist, mm } from './geom.ts';
import { OPENINGS } from './openings.ts';
import { DOC_VERSION, LIMITS, newId, type Area, type Finish, type HomeDoc, type Item, type Opening, type Pt, type Roof, type RoomInfo, type RoomUse, type Stair, type Wall } from './types.ts';

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Own keys only: a name like `__proto__` is no key. */
const has = (o: object, k: unknown): k is string => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const num = (v: unknown, lo: number, hi: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? mm(clamp(v, lo, hi)) : def);
const int = (v: unknown, lo: number, hi: number, def: number): number => Math.round(num(v, lo, hi, def));
const pick = <T extends string>(v: unknown, of: readonly T[], def: T): T => (of.includes(v as T) ? (v as T) : def);

export const USES: readonly RoomUse[] = ['room', 'living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'office', 'gaming', 'cinema', 'kids', 'hall', 'garage', 'gym', 'storage', 'laundry'];
export const COLOR = /^#[0-9a-f]{6}$/;

export function finish(v: unknown, s: string, c = '#ffffff'): Finish {
  if (!isObj(v)) return { s, c };
  return { s: has(FINISHES, v.s) ? v.s : s, c: typeof v.c === 'string' && COLOR.test(v.c.toLowerCase()) ? v.c.toLowerCase() : c };
}

export function normalizeDoc(raw: unknown): HomeDoc | null {
  if (!isObj(raw) || !isObj(raw.plot) || !Array.isArray(raw.levels)) return null;
  if (typeof raw.v !== 'number' || raw.v > DOC_VERSION) return null; // written by a newer app: do not guess
  const used = new Set<string>();
  const id = (v: unknown): string => {
    let k = typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v) && !used.has(v) ? v : newId();
    while (used.has(k)) k = newId();
    used.add(k);
    return k;
  };
  const list = (v: unknown, max: number): Raw[] => (Array.isArray(v) ? v.filter(isObj).slice(0, max) : []);
  const plot = { w: num(raw.plot.w, LIMITS.plotMin, LIMITS.plotMax, 24), d: num(raw.plot.d, LIMITS.plotMin, LIMITS.plotMax, 24), f: finish(raw.plot.f, 'grass') };
  const hw = plot.w / 2;
  const hd = plot.d / 2;
  const X = (v: unknown) => num(v, -hw, hw, 0);
  const Z = (v: unknown) => num(v, -hd, hd, 0);
  const levels = raw.levels.slice(0, LIMITS.levels).map((h) => num(h, LIMITS.levelMin, LIMITS.levelMax, 2.8));
  if (levels.length === 0) levels.push(2.8);
  const L = (v: unknown) => int(v, 0, levels.length - 1, 0);

  const walls = list(raw.walls, LIMITS.walls)
    .map((w): Wall => {
      const k = pick(w.k, ['wall', 'glass', 'low', 'fence', 'rail', 'hedge'] as const, 'wall');
      const f = k === 'glass' ? 'glass' : k === 'hedge' ? 'hedge' : 'paint';
      return { id: id(w.id), l: L(w.l), ax: X(w.ax), az: Z(w.az), bx: X(w.bx), bz: Z(w.bz), t: num(w.t, 0.04, 0.8, 0.15), h: num(w.h, 0, LIMITS.levelMax, 0), k, fa: finish(w.fa, f), fb: finish(w.fb, f) };
    })
    .filter((w) => dist(w.ax, w.az, w.bx, w.bz) > 0.05);
  const wallOf = new Map(walls.map((w) => [w.id, w]));
  const openings = list(raw.openings, LIMITS.openings)
    .filter((o) => has(OPENINGS, o.k) && typeof o.w === 'string' && wallOf.has(o.w))
    .map((o): Opening => {
      const d = OPENINGS[o.k as string]!;
      const w = wallOf.get(o.w as string)!;
      const len = dist(w.ax, w.az, w.bx, w.bz);
      const flip = int(o.flip, 0, 3, 0);
      return { id: id(o.id), w: w.id, at: num(o.at, 0, len, len / 2), k: o.k as string, sw: num(o.sw, d.min[0], d.max[0], d.w), sh: num(o.sh, d.min[1], d.max[1], d.h), y: d.y === 0 ? 0 : num(o.y, 0, 4, d.y), f: finish(o.f, 'paint'), ...(flip ? { flip } : {}) };
    });
  const rooms = list(raw.rooms, LIMITS.rooms).map((r): RoomInfo => ({ id: id(r.id), l: L(r.l), x: X(r.x), z: Z(r.z), use: pick(r.use, USES, 'room'), floor: finish(r.floor, 'oak'), ceil: finish(r.ceil, 'paint') }));
  const areas = list(raw.areas, LIMITS.areas)
    .map((a): Area => {
      const pts = (Array.isArray(a.pts) ? a.pts : []).filter((p): p is number[] => Array.isArray(p) && p.length === 2).slice(0, LIMITS.areaPoints).map((p): Pt => [X(p[0]), Z(p[1])]);
      const l = L(a.l);
      return { id: id(a.id), l, k: pick(a.k, ['terrace', 'path', 'pool', 'lawn', 'bed', 'drive'] as const, 'terrace'), pts, f: finish(a.f, 'deck'), ...(l > 0 ? { rail: pick(a.rail, ['glass', 'bars', 'none'] as const, 'glass') } : {}) };
    })
    .filter((a) => a.pts.length >= 3);
  const stairs = list(raw.stairs, LIMITS.stairs)
    .map((s): Stair => ({ id: id(s.id), l: L(s.l), x: X(s.x), z: Z(s.z), r: int(s.r, 0, 3, 0), w: num(s.w, 0.8, 2.4, 1), k: pick(s.k, ['closed', 'floating'] as const, 'floating'), f: finish(s.f, 'oak'), rail: pick(s.rail, ['glass', 'bars', 'none'] as const, 'glass') }))
    .filter((s) => s.l < levels.length - 1);
  const roofs = list(raw.roofs, LIMITS.roofs).map((r): Roof => ({ id: id(r.id), l: L(r.l), x: X(r.x), z: Z(r.z), w: num(r.w, 1, 40, 6), d: num(r.d, 1, 40, 6), k: pick(r.k, ['gable', 'hip', 'shed', 'pyramid'] as const, 'gable'), p: num(r.p, 5, 60, 30), o: num(r.o, 0, 1.5, 0.4), r: int(r.r, 0, 1, 0), f: finish(r.f, 'clayroof') }));
  const items = list(raw.items, LIMITS.items)
    .filter((i) => has(PIECES, i.k))
    .map((i): Item => {
      const p = PIECES[i.k as string]!;
      const m: Record<string, Finish> = {};
      if (isObj(i.m)) for (const [slot, f] of Object.entries(i.m)) if (has(p.slots, slot)) m[slot] = finish(f, p.slots[slot]![0], p.slots[slot]![1]);
      return { id: id(i.id), k: i.k as string, l: L(i.l), x: X(i.x), y: num(i.y, -1, 6, 0), z: Z(i.z), r: num(i.r, -360, 360, 0), s: num(i.s, 0.4, 2.5, 1), ...(Object.keys(m).length ? { m } : {}), ...(typeof i.on === 'boolean' ? { on: i.on } : {}) };
    });
  const shell = isObj(raw.shell) ? raw.shell : {};
  const env = isObj(raw.env) ? raw.env : {};
  return {
    v: DOC_VERSION,
    plot,
    base: num(raw.base, 0, LIMITS.baseMax, 0.15),
    levels,
    shell: { edge: finish(shell.edge, 'paint', '#f2f0eb'), top: finish(shell.top, 'gravel', '#cfccc4'), over: num(shell.over, 0, 1.5, 0), rim: num(shell.rim, 0, 1.2, 0.3) },
    walls,
    openings,
    rooms,
    areas,
    stairs,
    roofs,
    items,
    env: { hour: env.hour === -1 ? -1 : num(env.hour, 0, 24, 16), sky: pick(env.sky, ['clear', 'soft', 'overcast'] as const, 'clear'), north: num(env.north, -180, 180, 0) },
  };
}
