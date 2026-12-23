/**
 * The home seen from far away: outlines of the levels, roofs, openings in the outer walls, pools and trees, in a few kilobytes. The world map draws it.
 * `miniOf` is made on the owner's phone and sent along; `readMini` reads what somebody else sent and believes none of it.
 */
import { albedoOf, FINISHES, type FinishGroup } from './finishes.ts';
import { boundsOf, inside } from './geom.ts';
import { openingOf } from './openings.ts';
import { plansOf } from './plan.ts';
import { elevation, type Finish, type HomeDoc } from './types.ts';

export const MINI_STUFFS = ['wood', 'brick', 'stone', 'metal', 'paving', 'grass', 'straw'] as const;
export type MiniStuff = (typeof MINI_STUFFS)[number];
export const MINI_THINGS = ['lounger', 'sofa', 'parasol', 'tub', 'pergola', 'fire', 'table', 'fountain', 'bush', 'rock'] as const;
export type MiniThingKind = (typeof MINI_THINGS)[number];

export interface MiniLevel {
  /** Height of its floor and of its walls, metres. */
  y: number;
  h: number;
  wall: string;
  edge: string;
  /** What the outer walls are made of; left out for plaster. */
  m?: MiniStuff;
  /** Closed outlines as x, z, x, z ... */
  shape: number[][];
}
export interface MiniRoof {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** 0 gable, 1 hip or pyramid, 2 shed. */
  k: 0 | 1 | 2;
  /** The ridge runs along z. */
  turned: boolean;
  c: string;
  /** Left out for tiles. */
  m?: MiniStuff;
}
/** An opening in an outer wall: its foot, the direction of the wall (radians), its size; `door` = not glass. */
export interface MiniHole {
  x: number;
  y: number;
  z: number;
  a: number;
  w: number;
  h: number;
  door: boolean;
}
export interface MiniArea {
  water: boolean;
  c: string;
  shape: number[];
  m?: MiniStuff;
  /** A balcony or a terrace on an upper level: the height of its floor ... */
  y?: number;
  /** ... and its railing: 1 glass, 2 bars. */
  r?: 1 | 2;
}
/** A straight piece of garden wall, fence, railing or hedge: its middle, direction, length and height. */
export interface MiniFence {
  x: number;
  y: number;
  z: number;
  a: number;
  w: number;
  h: number;
  k: 'low' | 'fence' | 'rail' | 'hedge';
  c: string;
}
/** Things in the garden and on the terraces that one sees from above. */
export interface MiniThing {
  k: MiniThingKind;
  x: number;
  y: number;
  z: number;
  a: number;
  c: string;
}
export interface MiniTree {
  x: number;
  z: number;
  /** Height. */
  h: number;
  /** 0 round, 1 fir, 3 in blossom (the map's kinds). */
  k: 0 | 1 | 3;
}
export interface Mini {
  v: 1;
  w: number;
  d: number;
  ground: string;
  levels: MiniLevel[];
  roofs: MiniRoof[];
  holes: MiniHole[];
  areas: MiniArea[];
  trees: MiniTree[];
  /** Left out by older versions of the app. */
  fences?: MiniFence[];
  things?: MiniThing[];
}

const MOST = { levels: 4, shapes: 6, points: 28, roofs: 16, holes: 44, areas: 12, trees: 14, fences: 20, things: 18 } as const;
/** The server takes 6 KB; what does not matter from far away is left out first. */
export const MINI_BYTES = 5600;
const cm = (v: number) => Math.round(v * 10) / 10 || 0;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(255 * v ** (1 / 2.2)))).toString(16).padStart(2, '0');
const colorOf = (f: Finish): string => `#${albedoOf(f).map(byte).join('')}`;

const STUFF: Readonly<Partial<Record<FinishGroup, MiniStuff>>> = { wood: 'wood', brick: 'brick', stone: 'stone', tile: 'paving', metal: 'metal' };
function stuffOf(f: Finish): { m?: MiniStuff } {
  const m = f.s === 'deck' ? 'wood' : f.s === 'thatch' ? 'straw' : f.s === 'seamroof' ? 'metal' : f.s === 'grass' || f.s === 'meadow' ? 'grass' : f.s === 'pavers' || f.s === 'cobble' || f.s === 'gravel' ? 'paving' : STUFF[FINISHES[f.s]?.group ?? 'paint'];
  return m ? { m } : {};
}
const THINGS: Readonly<Record<string, MiniThingKind>> = {
  lounger: 'lounger', deckchair: 'lounger', hammock: 'lounger', 'sofa-outdoor': 'sofa', benchpark2: 'sofa', parasol: 'parasol', umbrellac: 'parasol', 'hot-tub': 'tub', pergola: 'pergola', 'fire-pit': 'fire', campfire: 'fire',
  stonefirepit: 'fire', picnictable: 'table', fountaina: 'fountain', hedge: 'bush', topiary: 'bush', 'planter-box': 'bush', tree_bush: 'bush', tree_bush2: 'bush', plantbush: 'bush', rock1: 'rock', rocks: 'rock',
};

const NATURAL: Readonly<Record<MiniThingKind, string>> = { lounger: '#f4f1ea', sofa: '#e6ddcf', parasol: '#f1ebdf', tub: '#b98a5e', pergola: '#a87c52', fire: '#8f8a84', table: '#a87c52', fountain: '#d8d2c8', bush: '#5f8f3e', rock: '#8f8a84' };

export function miniOf(doc: HomeDoc): Mini {
  const plans = plansOf(doc);
  const levels: MiniLevel[] = [];
  const holes: MiniHole[] = [];
  plans.forEach((plan, l) => {
    if (!plan.outlines.length || l >= MOST.levels) return;
    // the finish that covers most of the outside
    const far = new Map<string, { f: Finish; n: number }>();
    for (const s of plan.sides) {
      if (s.room >= 0 || s.wall.k !== 'wall') continue;
      const f = s.a ? s.wall.fa : s.wall.fb;
      const key = f.s + f.c;
      far.set(key, { f, n: (far.get(key)?.n ?? 0) + Math.abs(s.s1 - s.s0) });
    }
    const main = [...far.values()].sort((a, b) => b.n - a.n)[0]?.f ?? doc.shell.edge;
    const y = elevation(doc, l);
    levels.push({ y: cm(y), h: cm(doc.levels[l] ?? 2.8), wall: colorOf(main), edge: colorOf(doc.shell.edge), ...stuffOf(main), shape: plan.outlines.slice(0, MOST.shapes).map((o) => o.slice(0, MOST.points).flatMap(([x, z]) => [cm(x), cm(z)])) });
    const seen = new Set<string>();
    for (const s of plan.sides) {
      const w = s.wall;
      if (s.room >= 0 || w.l !== l) continue;
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
      const a = Math.atan2(-(w.bz - w.az), w.bx - w.ax);
      const add = (at: number, wide: number, foot: number, h: number, door: boolean) => holes.push({ x: cm(w.ax + ((w.bx - w.ax) * at) / len), y: cm(y + foot), z: cm(w.az + ((w.bz - w.az) * at) / len), a: Math.round(a * 100) / 100 || 0, w: cm(wide), h: cm(h), door });
      if (w.k === 'glass' && !seen.has(w.id)) add(len / 2, len - 0.4, 0.1, (w.h || doc.levels[l] || 2.8) - 0.3, false);
      for (const o of plan.openings.get(w.id) ?? []) {
        if (seen.has(o.id) || o.at < Math.min(s.s0, s.s1) || o.at > Math.max(s.s0, s.s1)) continue;
        seen.add(o.id);
        add(o.at, o.sw, o.y, o.sh, openingOf(o).fill !== 'glass');
      }
      seen.add(w.id);
    }
  });
  const roofs = doc.roofs.slice(0, MOST.roofs).map((r): MiniRoof => {
    const turned = r.r === 1;
    const reach = (turned ? r.w : r.d) / 2;
    const k = Math.tan((r.p * Math.PI) / 180);
    return { x: cm(r.x), y: cm(elevation(doc, r.l) + (doc.levels[r.l] ?? 2.8) + 0.25), z: cm(r.z), w: cm(r.w + r.o * 2), d: cm(r.d + r.o * 2), h: cm(r.k === 'shed' ? 2 * reach * k : reach * k), k: r.k === 'gable' ? 0 : r.k === 'shed' ? 2 : 1, turned, c: colorOf(r.f), ...stuffOf(r.f) };
  });
  const areas = doc.areas
    .filter((a) => a.l < MOST.levels && a.k !== 'lawn' && a.k !== 'bed')
    .sort((a, b) => Number(b.k === 'pool') - Number(a.k === 'pool') || b.l - a.l)
    .slice(0, MOST.areas)
    .map((a): MiniArea => ({ water: a.k === 'pool', c: a.k === 'pool' ? '#3ec6f2' : colorOf(a.f), shape: a.pts.slice(0, MOST.points).flatMap(([x, z]) => [cm(x), cm(z)]), ...(a.k === 'pool' ? {} : stuffOf(a.f)), ...(a.l > 0 ? { y: cm(elevation(doc, a.l)) } : {}), ...(a.rail === 'glass' ? { r: 1 as const } : a.rail === 'bars' ? { r: 2 as const } : {}) }));
  const home = plans[0]?.outlines ?? [];
  const TREE = { tree_oak: [9, 0], tree_ash: [8, 0], tree_aspen: [8, 0], tree_blossom: [5.5, 3], tree_pine: [9, 1], tree_ficus: [4, 0], palma: [7, 0], palmb: [7, 0] } as const;
  const trees = doc.items
    .filter((i) => i.l === 0 && i.k in TREE && !home.some((o) => inside(o, i.x, i.z)))
    .slice(0, MOST.trees)
    .map((i): MiniTree => {
      const [h, k] = TREE[i.k as keyof typeof TREE];
      return { x: cm(i.x), z: cm(i.z), h: cm(h * i.s), k };
    });
  const fences = doc.walls
    .filter((w) => w.k !== 'wall' && w.k !== 'glass' && w.l < MOST.levels && Math.hypot(w.bx - w.ax, w.bz - w.az) > 0.5)
    .sort((a, b) => b.l - a.l || Math.hypot(b.bx - b.ax, b.bz - b.az) - Math.hypot(a.bx - a.ax, a.bz - a.az))
    .slice(0, MOST.fences)
    .map((w): MiniFence => ({ x: cm((w.ax + w.bx) / 2), y: cm(elevation(doc, w.l)), z: cm((w.az + w.bz) / 2), a: Math.round(Math.atan2(-(w.bz - w.az), w.bx - w.ax) * 100) / 100 || 0, w: cm(Math.hypot(w.bx - w.ax, w.bz - w.az)), h: cm(w.h || 1), k: w.k as MiniFence['k'], c: colorOf(w.fa) }));
  const things = doc.items
    .filter((i) => i.k in THINGS && !(plans[i.l]?.outlines ?? []).some((o) => inside(o, i.x, i.z)) && i.l < MOST.levels)
    .sort((a, b) => MINI_THINGS.indexOf(THINGS[a.k]!) - MINI_THINGS.indexOf(THINGS[b.k]!))
    .slice(0, MOST.things)
    .map((i): MiniThing => {
      const k = THINGS[i.k]!;
      const f = Object.values(i.m ?? {})[0];
      return { k, x: cm(i.x), y: cm(elevation(doc, i.l)), z: cm(i.z), a: Math.round(i.r * 100) / 100 || 0, c: f ? colorOf(f) : NATURAL[k] };
    });
  const mini: Mini = { v: 1, w: cm(doc.plot.w), d: cm(doc.plot.d), ground: colorOf(doc.plot.f), levels, roofs, holes: holes.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MOST.holes), areas, trees, fences, things };
  while (JSON.stringify(mini).length > MINI_BYTES && mini.holes.length + mini.trees.length + mini.areas.length + fences.length + things.length > 0) {
    if (things.length > 6) things.pop();
    else if (fences.length > 8) fences.pop();
    else if (mini.holes.length > 16) mini.holes.length -= 2;
    else if (things.length) things.pop();
    else if (fences.length) fences.pop();
    else if (mini.trees.length) mini.trees.pop();
    else if (mini.areas.length) mini.areas.pop();
    else mini.holes.pop();
  }
  return mini;
}

/** Reads the outline of somebody's home; null when it is none. Every number is held within what a home can be. */
export function readMini(raw: unknown): Mini | null {
  const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const r = obj(raw);
  if (r.v !== 1) return null;
  const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a <= 0 && b >= 0 ? 0 : a);
  const list = (v: unknown, most: number) => (Array.isArray(v) ? v.slice(0, most) : []);
  const color = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '#f3ead9');
  const stuff = (v: unknown): { m?: MiniStuff } => (MINI_STUFFS.includes(v as MiniStuff) ? { m: v as MiniStuff } : {});
  const shape = (v: unknown) => {
    const p = list(v, MOST.points * 2).map((n) => num(n, -40, 40));
    return p.slice(0, p.length - (p.length % 2));
  };
  const at = (v: unknown) => num(v, -40, 40);
  return {
    v: 1,
    w: num(r.w, 10, 60),
    d: num(r.d, 10, 60),
    ground: color(r.ground),
    levels: list(r.levels, MOST.levels).map(obj).map((l) => ({ y: num(l.y, 0, 24), h: num(l.h, 2, 6), wall: color(l.wall), edge: color(l.edge), ...stuff(l.m), shape: list(l.shape, MOST.shapes).map(shape).filter((s) => s.length >= 6) })),
    roofs: list(r.roofs, MOST.roofs).map(obj).map((q) => ({ x: at(q.x), y: num(q.y, 0, 30), z: at(q.z), w: num(q.w, 1, 60), d: num(q.d, 1, 60), h: num(q.h, 0.1, 14), k: q.k === 1 ? 1 : q.k === 2 ? 2 : 0, turned: q.turned === true, c: color(q.c), ...stuff(q.m) })),
    holes: list(r.holes, MOST.holes).map(obj).map((q) => ({ x: at(q.x), y: num(q.y, 0, 28), z: at(q.z), a: num(q.a, -7, 7), w: num(q.w, 0.2, 30), h: num(q.h, 0.2, 6), door: q.door === true })),
    areas: list(r.areas, MOST.areas).map(obj).map((q) => ({ water: q.water === true, c: color(q.c), shape: shape(q.shape), ...stuff(q.m), ...(typeof q.y === 'number' ? { y: num(q.y, 0, 24) } : {}), ...(q.r === 1 || q.r === 2 ? { r: q.r as 1 | 2 } : {}) })).filter((q) => q.shape.length >= 6),
    trees: list(r.trees, MOST.trees).map(obj).map((q) => ({ x: at(q.x), z: at(q.z), h: num(q.h, 0.5, 12), k: q.k === 1 ? 1 : q.k === 3 ? 3 : 0 })),
    fences: list(r.fences, MOST.fences).map(obj).filter((q) => q.k === 'low' || q.k === 'fence' || q.k === 'rail' || q.k === 'hedge').map((q) => ({ x: at(q.x), y: num(q.y, 0, 24), z: at(q.z), a: num(q.a, -7, 7), w: num(q.w, 0.2, 60), h: num(q.h, 0.2, 4), k: q.k as MiniFence['k'], c: color(q.c) })),
    things: list(r.things, MOST.things).map(obj).filter((q) => MINI_THINGS.includes(q.k as MiniThingKind)).map((q) => ({ k: q.k as MiniThingKind, x: at(q.x), y: num(q.y, 0, 24), z: at(q.z), a: num(q.a, -400, 400), c: color(q.c) })),
  };
}

/** The part of the plot that matters from far away: the house, its pool and a little garden around them. */
export function miniFrame(m: Mini): { x: number; z: number; size: number } {
  const pts: [number, number][] = [];
  const add = (s: readonly number[]) => {
    for (let i = 0; i < s.length; i += 2) pts.push([s[i]!, s[i + 1]!]);
  };
  for (const l of m.levels) l.shape.forEach(add);
  for (const a of m.areas) if (a.water) add(a.shape);
  if (!pts.length) return { x: 0, z: 0, size: Math.max(m.w, m.d) };
  const b = boundsOf(pts);
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, size: Math.max(b.x1 - b.x0, b.z1 - b.z0) + 3 };
}
