/**
 * The home seen from far away: outlines of the levels, roofs, openings in the outer walls, pools and trees, in a few kilobytes. The world map draws it.
 * `miniOf` is made on the owner's phone and sent along; `readMini` reads what somebody else sent and believes none of it.
 */
import { albedoOf, FINISHES, type FinishGroup } from './finishes.ts';
import { PIECES } from './generated.ts';
import { inside } from './geom.ts';
import { openingOf } from './openings.ts';
import { plansOf } from './plan.ts';
import { elevation, type Finish, type HomeDoc } from './types.ts';

/** Raised whenever `miniOf` says more about a home: what was sent by an older version of the app is made again. */
export const MINI_FORMAT = 2;
export const MINI_STUFFS = ['wood', 'brick', 'stone', 'metal', 'paving', 'grass', 'straw', 'gravel'] as const;
export type MiniStuff = (typeof MINI_STUFFS)[number];
/** In the order of what matters most. */
export const MINI_THINGS = ['car', 'lounger', 'sofa', 'parasol', 'tub', 'pergola', 'fire', 'table', 'fountain', 'swing', 'planter', 'topiary', 'grill', 'lamp', 'bush', 'bench', 'flowers', 'bollard', 'rock'] as const;
export type MiniThingKind = (typeof MINI_THINGS)[number];

export interface MiniLevel {
  /** Height of its floor and of its walls, metres. */
  y: number;
  h: number;
  wall: string;
  edge: string;
  /** What the outer walls are made of; left out for plaster. */
  m?: MiniStuff;
  /** What its edges and the foundation are made of. */
  e?: MiniStuff;
  /** The colour and the stuff of the slab over it. */
  t?: string;
  tm?: MiniStuff;
  /** Nothing stands on it: how far its flat roof stands out, and the height of the roof's rim. */
  o?: number;
  r?: number;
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
  /** The colour of its frame; of its leaf when it is a door. */
  c?: string;
  /** Panes side by side and one over the other. */
  n?: number;
  b?: number;
}
/** A part of the outer walls in another finish than the rest: the middle of its foot on the surface, the direction of the wall, its size. */
export interface MiniSkin {
  x: number;
  y: number;
  z: number;
  a: number;
  w: number;
  h: number;
  c: string;
  m?: MiniStuff;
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
  /** 0 round, 1 fir, 2 light and slender, 3 in blossom, 4 palm (the map's kinds). */
  k: 0 | 1 | 2 | 3 | 4;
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
  /** All of these are left out by older versions of the app. */
  f?: number;
  skins?: MiniSkin[];
  fences?: MiniFence[];
  things?: MiniThing[];
}

const MOST = { levels: 4, shapes: 6, points: 28, roofs: 16, holes: 44, areas: 18, trees: 24, fences: 36, things: 36, skins: 20 } as const;
/** The server takes 12 KB as the database writes it; what does not matter from far away is left out first. */
export const MINI_BYTES = 11500;
/** Its size in the database, which puts a space behind every comma and colon. */
export function miniBytes(m: Mini): number {
  const s = JSON.stringify(m);
  let n = s.length;
  for (let i = 0; i < s.length; i++) if (s[i] === ',' || s[i] === ':') n++;
  return n;
}
const cm = (v: number) => Math.round(v * 10) / 10 || 0;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(255 * v ** (1 / 2.2)))).toString(16).padStart(2, '0');
const colorOf = (f: Finish): string => `#${albedoOf(f).map(byte).join('')}`;

const STUFF: Readonly<Partial<Record<FinishGroup, MiniStuff>>> = { wood: 'wood', brick: 'brick', tile: 'paving', metal: 'metal' };
const OWN_STUFF: Readonly<Record<string, MiniStuff>> = { deck: 'wood', thatch: 'straw', seamroof: 'metal', grass: 'grass', meadow: 'grass', pavers: 'paving', cobble: 'paving', stonewall: 'stone', gravel: 'gravel', sand: 'gravel', dirt: 'gravel' };
const stuffIs = (f: Finish): MiniStuff | undefined => OWN_STUFF[f.s] ?? STUFF[FINISHES[f.s]?.group ?? 'paint'];
function stuffOf(f: Finish): { m?: MiniStuff } {
  const m = stuffIs(f);
  return m ? { m } : {};
}
const THINGS: Readonly<Record<string, MiniThingKind>> = {
  coupe: 'car', supercar: 'car',
  lounger: 'lounger', deckchair: 'lounger', hammock: 'lounger', 'sofa-outdoor': 'sofa', benchpark2: 'bench', parasol: 'parasol', umbrellac: 'parasol', 'hot-tub': 'tub', pergola: 'pergola', 'fire-pit': 'fire', campfire: 'fire',
  stonefirepit: 'fire', picnictable: 'table', fountaina: 'fountain', hedge: 'bush', topiary: 'topiary', 'planter-box': 'planter', tree_bush: 'bush', tree_bush2: 'bush', plantbush: 'bush', rock1: 'rock', rocks: 'rock',
  'swing-chair': 'swing', bbq: 'grill', lamp_street: 'lamp', 'lamp-bollard': 'bollard', daisies: 'flowers',
};

const NATURAL: Readonly<Record<MiniThingKind, string>> = { car: '#e9ecef', swing: '#d9cbb6', planter: '#4a4d52', topiary: '#5f8f3e', grill: '#2b2e33', lamp: '#2b2e33', bench: '#a87c52', flowers: '#ffffff', bollard: '#2b2e33', lounger: '#f4f1ea', sofa: '#e6ddcf', parasol: '#f1ebdf', tub: '#b98a5e', pergola: '#a87c52', fire: '#8f8a84', table: '#a87c52', fountain: '#d8d2c8', bush: '#5f8f3e', rock: '#8f8a84' };

/** The colour a piece has as it is delivered, when that is what one sees of it. */
function paintOf(k: string): string | null {
  const slot = Object.values(PIECES[k]?.slots ?? {}).find(([f]) => f === 'carpaint');
  return slot ? colorOf({ s: slot[0], c: slot[1] }) : null;
}

export function miniOf(doc: HomeDoc): Mini {
  const plans = plansOf(doc);
  const levels: MiniLevel[] = [];
  const holes: MiniHole[] = [];
  const skins: MiniSkin[] = [];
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
    const tall = doc.levels[l] ?? 2.8;
    const { edge, top } = doc.shell;
    const [e, tm] = [stuffIs(edge), stuffIs(top)];
    const bare = !plans[l + 1]?.outlines.length;
    const pitched = doc.roofs.some((r) => r.l === l);
    levels.push({ y: cm(y), h: cm(tall), wall: colorOf(main), edge: colorOf(edge), ...stuffOf(main), ...(e ? { e } : {}), t: colorOf(top), ...(tm ? { tm } : {}), ...(bare ? { o: cm(doc.shell.over), r: pitched ? 0 : Math.round(doc.shell.rim * 100) / 100 } : {}), shape: plan.outlines.slice(0, MOST.shapes).map((o) => o.slice(0, MOST.points).flatMap(([x, z]) => [cm(x), cm(z)])) });
    const seen = new Set<string>();
    for (const s of plan.sides) {
      const w = s.wall;
      if (s.room >= 0 || w.l !== l) continue;
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
      const a = Math.atan2(-(w.bz - w.az), w.bx - w.ax);
      const own = s.a ? w.fa : w.fb;
      if (w.k === 'wall' && (own.s !== main.s || own.c !== main.c)) {
        const wide = Math.hypot(s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]);
        if (wide > 0.3) skins.push({ x: cm((s.p0[0] + s.p1[0]) / 2), y: cm(y), z: cm((s.p0[1] + s.p1[1]) / 2), a: Math.round(a * 100) / 100 || 0, w: cm(wide), h: cm(w.h || tall), c: colorOf(own), ...stuffOf(own) });
      }
      const add = (at: number, wide: number, foot: number, h: number, door: boolean, c: string, n: number, b: number) => holes.push({ x: cm(w.ax + ((w.bx - w.ax) * at) / len), y: cm(y + foot), z: cm(w.az + ((w.bz - w.az) * at) / len), a: Math.round(a * 100) / 100 || 0, w: cm(wide), h: cm(h), door, c, ...(n > 1 ? { n: Math.min(9, n) } : {}), ...(b > 1 ? { b: Math.min(5, b) } : {}) });
      if (w.k === 'glass' && !seen.has(w.id)) add(len / 2, len - 0.4, 0.1, (w.h || doc.levels[l] || 2.8) - 0.3, false, '#1d1e20', Math.round(len / 1.4), 1);
      for (const o of plan.openings.get(w.id) ?? []) {
        if (seen.has(o.id) || o.at < Math.min(s.s0, s.s1) || o.at > Math.max(s.s0, s.s1)) continue;
        seen.add(o.id);
        const def = openingOf(o);
        const glass = def.fill === 'glass' || def.fill === 'none';
        add(o.at, o.sw, o.y, o.sh, !glass, colorOf(o.f), glass ? Math.max(1, def.leaves) * (def.bars?.[0] ?? 1) : def.leaves, glass ? (def.bars?.[1] ?? 1) : 1);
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
    .filter((a) => a.l < MOST.levels && a.k !== 'lawn')
    .sort((a, b) => Number(b.k === 'pool') - Number(a.k === 'pool') || b.l - a.l || Number(a.k === 'bed') - Number(b.k === 'bed'))
    .slice(0, MOST.areas)
    .map((a): MiniArea => ({ water: a.k === 'pool', c: a.k === 'pool' ? '#3ec6f2' : colorOf(a.f), shape: a.pts.slice(0, MOST.points).flatMap(([x, z]) => [cm(x), cm(z)]), ...(a.k === 'pool' ? {} : stuffOf(a.f)), ...(a.l > 0 ? { y: cm(elevation(doc, a.l)) } : {}), ...(a.rail === 'glass' ? { r: 1 as const } : a.rail === 'bars' ? { r: 2 as const } : {}) }));
  const home = plans[0]?.outlines ?? [];
  const TREE = { tree_oak: [9, 0], tree_ash: [8, 0], tree_aspen: [8, 2], tree_blossom: [5.5, 3], tree_pine: [9, 1], tree_ficus: [4, 0], palma: [7, 4], palmb: [7, 4] } as const;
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
      return { k, x: cm(i.x), y: cm(elevation(doc, i.l)), z: cm(i.z), a: Math.round(i.r) || 0, c: f ? colorOf(f) : (paintOf(i.k) ?? NATURAL[k]) };
    });
  const mini: Mini = { v: 1, f: MINI_FORMAT, w: cm(doc.plot.w), d: cm(doc.plot.d), ground: colorOf(doc.plot.f), levels, roofs, holes: holes.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MOST.holes), areas, trees, fences, things, skins: skins.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MOST.skins) };
  // the longest list of small things gets shorter first; the house itself goes last
  while (miniBytes(mini) > MINI_BYTES) {
    if (things.length > 8) things.pop();
    else if (fences.length > 10) fences.pop();
    else if (mini.trees.length > 8) mini.trees.pop();
    else if (mini.holes.length > 20) mini.holes.length -= 2;
    else if (things.length) things.pop();
    else if (fences.length) fences.pop();
    else if (mini.trees.length) mini.trees.pop();
    else if (mini.areas.length) mini.areas.pop();
    else if (mini.skins!.length) mini.skins!.pop();
    else if (mini.holes.length) mini.holes.pop();
    else break;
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
  const made = (v: unknown) => MINI_STUFFS.find((x) => x === v);
  const few = (v: unknown, most: number) => (typeof v === 'number' && v > 1 ? Math.min(most, Math.round(v)) : 1);
  return {
    v: 1,
    ...(typeof r.f === 'number' ? { f: num(r.f, 1, 99) } : {}),
    w: num(r.w, 10, 60),
    d: num(r.d, 10, 60),
    ground: color(r.ground),
    levels: list(r.levels, MOST.levels).map(obj).map((l) => ({ y: num(l.y, 0, 24), h: num(l.h, 2, 6), wall: color(l.wall), edge: color(l.edge), ...stuff(l.m), ...(made(l.e) ? { e: made(l.e) } : {}), ...(l.t === undefined ? {} : { t: color(l.t) }), ...(made(l.tm) ? { tm: made(l.tm) } : {}), ...(typeof l.o === 'number' ? { o: num(l.o, 0, 2) } : {}), ...(typeof l.r === 'number' ? { r: num(l.r, 0, 1.5) } : {}), shape: list(l.shape, MOST.shapes).map(shape).filter((s) => s.length >= 6) })),
    roofs: list(r.roofs, MOST.roofs).map(obj).map((q) => ({ x: at(q.x), y: num(q.y, 0, 30), z: at(q.z), w: num(q.w, 1, 60), d: num(q.d, 1, 60), h: num(q.h, 0.1, 14), k: q.k === 1 ? 1 : q.k === 2 ? 2 : 0, turned: q.turned === true, c: color(q.c), ...stuff(q.m) })),
    holes: list(r.holes, MOST.holes).map(obj).map((q) => ({ x: at(q.x), y: num(q.y, 0, 28), z: at(q.z), a: num(q.a, -7, 7), w: num(q.w, 0.2, 30), h: num(q.h, 0.2, 6), door: q.door === true, ...(q.c === undefined ? {} : { c: color(q.c) }), ...(few(q.n, 9) > 1 ? { n: few(q.n, 9) } : {}), ...(few(q.b, 5) > 1 ? { b: few(q.b, 5) } : {}) })),
    ...(r.skins === undefined ? {} : { skins: list(r.skins, MOST.skins).map(obj).map((q) => ({ x: at(q.x), y: num(q.y, 0, 24), z: at(q.z), a: num(q.a, -7, 7), w: num(q.w, 0.2, 60), h: num(q.h, 0.2, 6), c: color(q.c), ...stuff(q.m) })) }),
    areas: list(r.areas, MOST.areas).map(obj).map((q) => ({ water: q.water === true, c: color(q.c), shape: shape(q.shape), ...stuff(q.m), ...(typeof q.y === 'number' ? { y: num(q.y, 0, 24) } : {}), ...(q.r === 1 || q.r === 2 ? { r: q.r as 1 | 2 } : {}) })).filter((q) => q.shape.length >= 6),
    trees: list(r.trees, MOST.trees).map(obj).map((q) => ({ x: at(q.x), z: at(q.z), h: num(q.h, 0.5, 12), k: ([1, 2, 3, 4] as const).find((x) => x === q.k) ?? 0 })),
    fences: list(r.fences, MOST.fences).map(obj).filter((q) => q.k === 'low' || q.k === 'fence' || q.k === 'rail' || q.k === 'hedge').map((q) => ({ x: at(q.x), y: num(q.y, 0, 24), z: at(q.z), a: num(q.a, -7, 7), w: num(q.w, 0.2, 60), h: num(q.h, 0.2, 4), k: q.k as MiniFence['k'], c: color(q.c) })),
    things: list(r.things, MOST.things).map(obj).filter((q) => MINI_THINGS.includes(q.k as MiniThingKind)).map((q) => ({ k: q.k as MiniThingKind, x: at(q.x), y: num(q.y, 0, 24), z: at(q.z), a: num(q.a, -400, 400), c: color(q.c) })),
  };
}

export interface MiniSpace {
  /** Metres of the plot to a place between -half and half. */
  x: (v: number) => number;
  z: (v: number) => number;
  /** Size of one metre at the house. */
  s: number;
}
/**
 * How a whole plot fits on a small one: the house stays large and true to its shape, the garden around it is drawn closer together. Everything keeps its side and its order,
 * so the pool, the drive and the garden wall are where they are at home.
 */
export function miniSpace(m: Mini, half: number): MiniSpace {
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  const add = (x: number, z: number) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  };
  const all = (s: readonly number[]) => {
    for (let i = 0; i < s.length; i += 2) add(s[i]!, s[i + 1]!);
  };
  for (const l of m.levels) l.shape.forEach(all);
  for (const a of m.areas) if (a.y !== undefined) all(a.shape);
  for (const r of m.roofs) {
    add(r.x - r.w / 2, r.z - r.d / 2);
    add(r.x + r.w / 2, r.z + r.d / 2);
  }
  const [w, d] = [m.w / 2, m.d / 2];
  const whole = half / Math.max(w, d);
  if (x0 > x1) return { x: (v) => v * whole, z: (v) => v * whole, s: whole };
  // what lies close to the house belongs to it
  const near = m.areas.filter((a) => a.water && a.y === undefined);
  const size = Math.max(x1 - x0, z1 - z0);
  for (const a of near) {
    const kept = [x0, x1, z0, z1] as const;
    all(a.shape);
    if (Math.max(x1 - x0, z1 - z0) > size * 1.12) [x0, x1, z0, z1] = kept;
  }
  const hold = (v: number, e: number) => Math.max(-e, Math.min(e, v));
  [x0, x1, z0, z1] = [hold(x0 - 0.8, w), hold(x1 + 0.8, w), hold(z0 - 0.8, d), hold(z1 + 0.8, d)];
  /** Ground the garden keeps on both sides of the house. */
  const garden = (a: number, b: number, e: number) => Math.min(0.2 * half, (a + e) * 0.09 * half) + Math.min(0.2 * half, (e - b) * 0.09 * half);
  const s = Math.max(whole, Math.min(0.42, (2 * half - garden(x0, x1, w)) / (x1 - x0), (2 * half - garden(z0, z1, d)) / (z1 - z0)));
  const axis = (a: number, b: number, e: number) => {
    const [left, right] = [a + e, e - b];
    const rest = 2 * half - (b - a) * s;
    const k = left + right > 0.01 ? Math.min(s, Math.max(0, rest) / (left + right)) : 0;
    const from = -((b - a) * s + (left + right) * k) / 2 + left * k;
    return (v: number) => hold(v < a ? from - (a - v) * k : v > b ? from + (b - a) * s + (v - b) * k : from + (v - a) * s, half);
  };
  return { x: axis(x0, x1, w), z: axis(z0, z1, d), s };
}
