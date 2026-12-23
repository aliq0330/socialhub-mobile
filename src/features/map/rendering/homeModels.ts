/**
 * Houses on the map: a home's own outline or one of the ready-made ones, with its garden, and the ground for sale. Everything comes in three finenesses:
 * 0 from near (window frames, railings, garden things), 1 from a little above, 2 from far away (only its shape and the light in its windows).
 */
import { miniFrame, readMini, type Mini, type MiniStuff, type MiniThing } from '../../homes/public.ts';
import { ROOFS, type StyleId } from '../engine/land.ts';
import type { Plot } from '../engine/layout.ts';
import { LAWNS } from './landMesh.ts';
import { Kit, M, type Solid, type Stuff } from './kit.ts';

export type Fineness = 0 | 1 | 2;
/** Distances (from the eye to the edge of a neighbourhood) between which each fineness is drawn. */
export const SEEN: readonly (readonly [from: number, to: number])[] = [[-1e9, 95], [95, 560], [560, 1e9]];

const WHITE = '#FBF8F2';
const WALL = '#F7EEDF';
const LAWN = '#93B96C';
const STONE = '#CFC7B9';
const WOOD = '#A9784E';
const FRAME = '#FDFBF6';
const DARK = '#3B4150';
const LIGHT = '#FFD79A';
const PATHS = '#D9CEBC';

export interface HouseLook {
  style: StyleId;
  roof: number;
  mini: unknown;
  /** Somebody is in: the windows shine. */
  lit: boolean;
}
/** What stands on a plot: nothing yet (for sale), or a house. */
export type PlotState = { kind: 'free' } | { kind: 'house'; look: HouseLook };
/** The grass of the island a plot lies on. */
let lawn = LAWN;

const STUFF: Readonly<Record<MiniStuff, Stuff>> = { wood: M.wood, brick: M.brick, stone: M.rock, metal: M.plain, paving: M.paving, grass: M.grass, straw: M.wood };
const stuffOf = (m: MiniStuff | undefined, or: Stuff): Stuff => (m ? STUFF[m] : or);

// ---- pieces ----------------------------------------------------------------------------------------------------------------------------

/** A window: its frame, the glass, bars across a wide one and a sill. (x, y, z) is the middle of its foot on the wall, `ry` the way it looks. */
function pane(k: Kit, f: Fineness, w: number, h: number, x: number, y: number, z: number, ry: number, glow: number, frame = FRAME): void {
  k.at(x, y, z, ry);
  if (f > 0) k.as(M.glass).box(w, h, 0.1, LIGHT, 0, 0, 0, { glow });
  else {
    const e = 0.055;
    k.box(w + e * 2, e, 0.13, frame, 0, h, 0).box(w + e * 4, e, 0.2, frame, 0, -e, 0.02).box(e, h, 0.13, frame, -w / 2 - e / 2, 0, 0).box(e, h, 0.13, frame, w / 2 + e / 2, 0, 0);
    k.as(M.glass).box(w, h, 0.07, LIGHT, 0, 0, 0, { glow });
    const n = Math.min(5, Math.round(w / 0.62));
    for (let i = 1; i < n; i++) k.box(0.035, h, 0.1, frame, -w / 2 + (w * i) / n, 0, 0);
    if (h > 0.85 && w < 1.3) k.box(w, 0.035, 0.1, frame, 0, h * 0.62, 0);
  }
  k.up();
}
function door(k: Kit, f: Fineness, x: number, z: number, color: string, ry = 0, y = 0, w = 0.7, h = 1.15): void {
  k.at(x, y, z, ry).as(M.wood).box(w, h, 0.1, color);
  if (!f) {
    k.box(w + 0.16, 0.08, 0.15, FRAME, 0, h, 0).box(0.08, h, 0.15, FRAME, -w / 2 - 0.04).box(0.08, h, 0.15, FRAME, w / 2 + 0.04).ball(0.035, '#E9C36A', w * 0.32, h * 0.46, 0.08, 0);
    k.as(M.paving).box(w + 0.5, 0.1, 0.5, STONE, 0, -0.02, 0.28).box(0.1, 0.16, 0.1, '#FFE3A8', w / 2 + 0.24, h * 0.72, 0.06, { glow: 0.8 });
  }
  k.up();
}
/** A pitched roof with eaves and gable walls, its ridge along x (`turned`: along z). (x, y, z): the middle of its foot. */
function gable(k: Kit, f: Fineness, w: number, h: number, d: number, color: string, wall: string, x: number, y: number, z: number, turned = false, wallStuff: Stuff = M.plaster, stuff: Stuff = M.tile): void {
  k.at(x, y, z, turned ? Math.PI / 2 : 0);
  if (f === 2) k.as(stuff).roof(w, h, d, color);
  else {
    const t = 0.11;
    k.as(wallStuff).roof(w - 0.36, h * 0.94, d - 0.3, wall);
    const a = Math.atan2(h, d / 2), l = Math.hypot(h, d / 2) + t * 0.4;
    for (const s of [1, -1]) k.as(stuff).box(w, t, l, color, 0, h / 2 - t / 2, (s * d) / 4, { rx: s * a });
    if (!f) k.as(stuff).box(w + 0.04, 0.09, 0.2, color, 0, h - 0.02, 0);
  }
  k.up();
}
function chimney(k: Kit, f: Fineness, x: number, y: number, z: number, h: number): void {
  k.as(M.brick).box(0.44, h, 0.44, '#A5614B', x, y, z);
  if (!f) k.box(0.54, 0.08, 0.54, STONE, x, y + h, z).cyl(0.1, 0.12, 0.2, '#8A4B38', x - 0.08, y + h + 0.08, z, 7);
}
/** A railing between two points. */
function rail(k: Kit, f: Fineness, ax: number, az: number, bx: number, bz: number, y: number, h: number, glass: boolean): void {
  const l = Math.hypot(bx - ax, bz - az);
  if (l < 0.15 || f === 2) return;
  k.at((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax));
  if (glass) k.as(M.glass).box(l, h * 0.92, 0.03, '#DDEFF6');
  else {
    k.box(l, 0.035, 0.035, DARK, 0, h * 0.12, 0);
    if (!f) for (let i = 0; i <= Math.min(14, Math.round(l / 0.16)); i++) k.box(0.022, h, 0.022, DARK, -l / 2 + (l * i) / Math.max(1, Math.min(14, Math.round(l / 0.16))), 0, 0);
  }
  k.box(l, 0.045, 0.06, glass ? '#C9CED4' : DARK, 0, h, 0);
  k.up();
}
function car(k: Kit, x: number, z: number, ry: number, c: string): void {
  k.at(x, 0.06, z, ry, 0.95).box(1.7, 0.32, 0.8, c, 0, 0.14, 0).box(0.98, 0.28, 0.7, c, -0.08, 0.46, 0).as(M.glass).box(1.02, 0.18, 0.62, '#4A6072', -0.08, 0.5, 0).as(M.glass).box(0.82, 0.18, 0.73, '#4A6072', -0.08, 0.5, 0);
  for (const s of [-0.52, 0.52]) k.box(0.34, 0.3, 0.86, '#22252C', s, 0, 0);
  k.box(0.04, 0.09, 0.62, '#FFF3C8', 0.86, 0.28, 0).box(0.04, 0.09, 0.62, '#C62F2F', -0.86, 0.28, 0).up();
}
/** Things of the garden, 1 = one unit of the map. */
function thing(k: Kit, kind: MiniThing['k'], c: string, s: number): void {
  switch (kind) {
    case 'lounger':
      k.as(M.wood).box(0.66 * s, 0.24 * s, 1.35 * s, WOOD, 0, 0, 0.3 * s).box(0.6 * s, 0.09 * s, 1.3 * s, c, 0, 0.24 * s, 0.3 * s).box(0.6 * s, 0.09 * s, 0.75 * s, c, 0, 0.4 * s, -0.62 * s, { rx: 0.55 });
      break;
    case 'sofa':
      k.box(2 * s, 0.4 * s, 0.85 * s, c).box(2 * s, 0.78 * s, 0.22 * s, c, 0, 0, -0.34 * s);
      break;
    case 'parasol':
      k.cyl(0.05 * s, 0.05 * s, 2.3 * s, '#E9E2D4', 0, 0, 0, 5).cone(1.5 * s, 0.6 * s, c, 0, 2.05 * s, 0, 8);
      break;
    case 'tub':
      k.as(M.wood).cyl(1.05 * s, 1.05 * s, 0.85 * s, c, 0, 0, 0, 14).as(M.pool).cyl(0.9 * s, 0.9 * s, 0.04 * s, '#58C9E0', 0, 0.85 * s, 0, 14);
      break;
    case 'pergola':
      for (const x of [-1.8, 1.8]) for (const z of [-1.3, 1.3]) k.as(M.wood).box(0.13 * s, 2.4 * s, 0.13 * s, WOOD, x * s, 0, z * s);
      for (let i = 0; i < 7; i++) k.as(M.wood).box(0.12 * s, 0.14 * s, 3 * s, WOOD, (-1.95 + i * 0.65) * s, 2.4 * s, 0);
      break;
    case 'fire':
      k.as(M.rock).cyl(0.55 * s, 0.6 * s, 0.4 * s, c, 0, 0, 0, 9).cone(0.3 * s, 0.6 * s, '#FFB04A', 0, 0.35 * s, 0, 6, { glow: 1 });
      break;
    case 'table':
      k.as(M.wood).box(1.1 * s, 0.09 * s, 2.2 * s, c, 0, 0.7 * s, 0).box(0.14 * s, 0.7 * s, 1.6 * s, c);
      for (const x of [-0.95, 0.95]) k.as(M.wood).box(0.36 * s, 0.42 * s, 2.2 * s, c, x * s, 0, 0);
      break;
    case 'fountain':
      k.as(M.paving).cyl(2.2 * s, 2.4 * s, 0.5 * s, c, 0, 0, 0, 16).as(M.pool).cyl(1.95 * s, 1.95 * s, 0.05 * s, '#58C9E0', 0, 0.48 * s, 0, 16).cyl(0.2 * s, 0.4 * s, 1.7 * s, c, 0, 0.5 * s, 0, 8).cyl(0.9 * s, 0.35 * s, 0.25 * s, c, 0, 1.7 * s, 0, 12);
      break;
    case 'bush':
      k.as(M.leaf).ball(0.6 * s, '#7FB24A', 0, 0.45 * s, 0, 1).as(M.leaf).ball(0.42 * s, '#93C458', 0.4 * s, 0.35 * s, 0.2 * s, 1);
      break;
    default:
      k.as(M.rock).cyl(0.35 * s, 0.7 * s, 0.6 * s, '#A59C90', 0, 0, 0, 6);
  }
}
/** A tree with a full crown. */
function tree(k: Kit, f: Fineness, x: number, z: number, s: number, kind: number, y = 0): void {
  if (f === 2) return;
  if (f === 1) {
    const leaf = ['#7DB04A', '#55946A', '#A6CC5C', '#F2A7C3', '#7DBB50'][kind]!;
    if (kind === 1) k.as(M.leaf).cone(0.95 * s, 2.5 * s, leaf, x, y + 0.3 * s, z, 6);
    else k.as(M.leaf).ball(0.98 * s, leaf, x, y + 1.5 * s, z, 1);
    return;
  }
  k.tree(x, z, s, kind, y);
}

// ---- somebody's own home ----------------------------------------------------------------------------------------------------------------

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (c: readonly number[]): string => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
/** Colours of the home builder are those of a real surface: under the open sky of the map a dark one needs a little more light. */
const airy = (hex: string): string => hexOf(rgb(hex).map((v) => 255 * (v / 255) ** 0.8));
/** A lawn is as green as the ones around it. */
function groundOf(hex: string): [string, Stuff] {
  const [r, g, b] = rgb(hex) as [number, number, number];
  if (g >= r * 0.96 && g > b) return [lawn, M.grass];
  return [airy(hex), M.paving];
}
type P2 = [number, number];
function within(p: readonly P2[], x: number, z: number): boolean {
  let yes = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i]!, [bx, bz] = p[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) yes = !yes;
  }
  return yes;
}
/** Metres to units of the map: the whole house fits on its plot. */
const scaleOf = (m: Mini): { x: number; z: number; s: number; up: number } => {
  const f = miniFrame(m);
  const s = Math.min(7.1 / f.size, 0.6);
  return { x: f.x, z: f.z, s, up: s * 1.12 };
};
const EDGE = 3.62;

function drawOwn(k: Kit, m: Mini, glow: number, f: Fineness): void {
  const { x: fx, z: fz, s, up } = scaleOf(m);
  const X = (x: number) => (x - fx) * s, Z = (z: number) => (z - fz) * s, Y = (y: number) => y * up;
  const hold = (v: number) => Math.max(-EDGE, Math.min(EDGE, v));
  const outline = (p: readonly number[], cut = false): P2[] => {
    const out: P2[] = [];
    for (let i = 0; i < p.length; i += 2) out.push(cut ? [hold(X(p[i]!)), hold(Z(p[i + 1]!))] : [X(p[i]!), Z(p[i + 1]!)]);
    return out;
  };
  const size = (p: readonly P2[]) => Math.abs(p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * q[1], 0)) / 2;
  const walls = m.levels.map((l) => l.shape.map((o) => outline(o)));

  m.areas.forEach((a, i) => {
    if (a.y === undefined) {
      const p = outline(a.shape, true);
      if (size(p) < 0.05) return;
      if (a.water) {
        if (f < 2) {
          const [mx, mz] = [0, 1].map((q) => p.reduce((v, w) => v + w[q]!, 0) / p.length) as P2;
          k.as(M.paving).prism(p.map(([x, z]) => [hold(x + Math.sign(x - mx) * 0.24), hold(z + Math.sign(z - mz) * 0.24)] as const), 0.075, '#E9E0D0', 0.012, '#E9E0D0', M.paving);
        }
        k.prism(p, 0.03, '#43C3DC', 0.065, '#43C3DC', M.pool);
      } else k.prism(p, 0.03 + (i % 3) * 0.006, airy(a.c), 0.01, airy(a.c), stuffOf(a.m, M.paving));
      return;
    }
    if (f === 2) return;
    // a balcony or a terrace upstairs
    const p = outline(a.shape);
    const y = Y(a.y);
    k.prism(p, 0.14, airy(a.c), y - 0.12, airy(a.c), stuffOf(a.m, M.paving));
    const here = m.levels.findIndex((l) => Math.abs(l.y - a.y!) < 1.2);
    if (a.r) p.forEach((q, j) => {
      const e = p[(j + 1) % p.length]!;
      // not along the house itself
      const [mx, mz] = [(q[0] + e[0]) / 2, (q[1] + e[1]) / 2];
      const l = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1;
      const [nx, nz] = [(-(e[1] - q[1]) / l) * 0.16, ((e[0] - q[0]) / l) * 0.16];
      if ((walls[here] ?? []).some((o) => within(o, mx + nx, mz + nz) || within(o, mx - nx, mz - nz))) return;
      rail(k, f, q[0], q[1], e[0], e[1], y + 0.02, up * 1.02, a.r === 1);
    });
  });

  m.levels.forEach((l, i) => {
    const wall = airy(l.wall), edge = airy(l.edge), stuff = stuffOf(l.m, M.plaster);
    const above = walls[i + 1];
    for (const p of walls[i]!) {
      if (i === 0 && f < 2) k.as(M.rock).prism(p.map(([x, z]) => [x * 1.012, z * 1.012] as const), Y(l.y) + 0.1, '#A79F94');
      k.as(stuff).prism(p, Y(l.h), wall, Y(l.y));
      const top = Y(l.y + l.h);
      if (above) k.prism(p, 0.1, edge, top - 0.05, edge, M.paving);
      else {
        // a flat roof with its rim, and what stands on it
        k.prism(p, 0.12, edge, top - 0.02, '#CBC5BB', M.paving);
        if (f === 0) p.forEach((q, j) => {
          const e = p[(j + 1) % p.length]!;
          const long = Math.hypot(e[0] - q[0], e[1] - q[1]);
          if (long > 0.1) k.box(long + 0.1, 0.17, 0.1, edge, (q[0] + e[0]) / 2, top + 0.08, (q[1] + e[1]) / 2, { ry: Math.atan2(-(e[1] - q[1]), e[0] - q[0]) });
        });
      }
    }
  });
  for (const r of m.roofs) {
    const w = r.w * s, d = r.d * s, h = Y(r.h);
    const [x, y, z] = [X(r.x), Y(r.y), Z(r.z)];
    const c = airy(r.c), stuff = stuffOf(r.m, M.tile);
    if (r.k === 1) {
      k.as(stuff).hip(w, h, d, c, x, y + (f < 2 ? 0.07 : 0), z);
      if (f < 2) k.box(w, 0.08, d, c, x, y, z);
    } else if (r.k === 2) {
      const [a, b] = r.turned ? [d, w] : [w, d];
      k.at(x, y, z, r.turned ? Math.PI / 2 : 0).as(stuff).box(a, 0.12, Math.hypot(b, h), c, 0, h / 2, 0, { rx: Math.atan2(h, b) }).up();
    } else gable(k, f, r.turned ? d : w, h, r.turned ? w : d, c, airy(m.levels.at(-1)?.wall ?? WALL), x, y, z, r.turned, stuffOf(m.levels.at(-1)?.m, M.plaster), stuff);
  }
  const deep = Math.max(0.12, 0.44 * s);
  const holes = f === 2 ? m.holes.filter((h) => !h.door).slice(0, 5) : m.holes;
  for (const h of holes) {
    const w = h.w * s, hh = Y(h.h);
    if (h.door) {
      k.at(X(h.x), Y(h.y), Z(h.z), h.a).as(M.wood).box(w, hh, deep, '#7A5238');
      if (!f) k.box(w + 0.1, 0.05, deep + 0.05, FRAME, 0, hh, 0).box(w + 0.5, 0.05, deep + 0.6, DARK, 0, hh + 0.12, 0);
      k.up();
      continue;
    }
    k.at(X(h.x), Y(h.y), Z(h.z), h.a);
    if (!f) {
      const e = 0.05, d = deep + 0.05;
      k.box(w + e * 2, e, d, DARK, 0, hh, 0).box(w + e * 2, e, d + 0.04, DARK, 0, -e, 0).box(e, hh, d, DARK, -w / 2 - e / 2).box(e, hh, d, DARK, w / 2 + e / 2);
      const n = Math.min(6, Math.round(w / 0.7));
      for (let i = 1; i < n; i++) k.box(0.03, hh, d - 0.02, DARK, -w / 2 + (w * i) / n);
    }
    k.as(M.glass).box(w, hh, deep, LIGHT, 0, 0, 0, { glow }).up();
  }
  if (f === 2) return;
  const low = (m.levels[0]?.y ?? 0) + 0.3;
  for (const q of m.fences ?? []) {
    const [x, z] = [X(q.x), Z(q.z)];
    // the outline of the plot is the map's own; what stands around the house stays
    if (q.y < 0.5 && Math.max(Math.abs(x), Math.abs(z)) > EDGE) continue;
    const h = Y(q.h), dx = Math.cos(q.a), dz = -Math.sin(q.a);
    // only as long as it stays on the plot
    let [a, b] = [-(q.w * s) / 2, (q.w * s) / 2];
    if (q.y <= low) for (const [o, d] of [[x, dx], [z, dz]] as const) if (Math.abs(d) < 0.02) b = Math.abs(o) > EDGE ? a : b;
    else {
      const [u, v] = [(-EDGE - o) / d, (EDGE - o) / d];
      a = Math.max(a, Math.min(u, v));
      b = Math.min(b, Math.max(u, v));
    }
    if (b - a < 0.2) continue;
    const m = (a + b) / 2;
    if (q.k === 'hedge') k.as(M.hedge).box(b - a, h, 0.26, '#6FA045', x + dx * m, Y(q.y), z + dz * m, { ry: q.a });
    else if (q.k === 'low') k.as(M.plaster).box(b - a, h, 0.13, airy(q.c), x + dx * m, Y(q.y), z + dz * m, { ry: q.a });
    else rail(k, f, x + dx * a, z + dz * a, x + dx * b, z + dz * b, Y(q.y), h, false);
  }
  for (const q of m.things ?? []) {
    const [x, z] = [X(q.x), Z(q.z)];
    if (Math.max(Math.abs(x), Math.abs(z)) > EDGE - 0.1 || (f === 1 && q.k !== 'parasol' && q.k !== 'bush')) continue;
    k.at(x, Y(q.y) + 0.03, z, (q.a * Math.PI) / 180);
    thing(k, q.k, airy(q.c), s * 1.1);
    k.up();
  }
  for (const t of m.trees) {
    const [x, z] = [X(t.x), Z(t.z)];
    const size1 = Math.max(0.32, Math.min(1.15, (t.h * s) / 2.6));
    if (Math.max(Math.abs(x), Math.abs(z)) + size1 * 0.6 < 4) tree(k, f, x, z, size1, t.k);
  }
}

// ---- the ready-made ones ----------------------------------------------------------------------------------------------------------------

function drawReady(k: Kit, style: StyleId, roof: string, glow: number, f: Fineness): void {
  const near = f === 0, some = f < 2;
  const win = (w: number, h: number, x: number, y: number, z: number, ry = 0) => pane(k, f, w, h, x, y, z, ry, glow);
  const L = -Math.PI / 2, R = Math.PI / 2, B = Math.PI;
  switch (style) {
    case 'villa': {
      // white cubes, a wall of wood, much glass, a terrace on the roof and a pool
      k.as(M.plaster).box(4.7, 1.6, 3.2, WHITE, -0.3, 0, -1).box(5, 0.16, 3.6, '#E4DED2', -0.3, 1.6, -0.95);
      k.as(M.plaster).box(2.9, 1.45, 2.7, WHITE, -1.05, 1.76, -1.15).box(3.4, 0.16, 3.2, roof, -1.05, 3.21, -1.1);
      k.as(M.wood).box(1.15, 1.6, 0.12, WOOD, -2, 0, 0.62);
      pane(k, f, 2.5, 1.25, 0.72, 0.14, 0.62, 0, glow, DARK);
      pane(k, f, 2.2, 1.05, -1.05, 1.98, 0.22, 0, glow, DARK);
      if (some) {
        door(k, f, -2, 0.7, roof);
        pane(k, f, 1.8, 0.9, 2.07, 0.4, -1.1, R, glow, DARK);
        pane(k, f, 1.4, 0.9, -2.52, 2, -1.15, L, glow, DARK);
        pane(k, f, 2.2, 0.8, -0.6, 0.5, -2.62, B, glow, DARK);
        rail(k, f, 0.45, 0.78, 2.12, 0.78, 1.76, 0.42, true);
        rail(k, f, 2.12, 0.78, 2.12, -2.65, 1.76, 0.42, true);
        k.as(M.wood).box(3.4, 0.09, 2.1, '#BE9468', 1.6, 0, 2.05);
      }
      k.as(M.pool).box(2.7, 0.03, 1.2, '#43C3DC', 1.7, 0.09, 2.25);
      if (near) {
        for (const x of [0.75, 1.5]) k.at(x + 0.1, 1.76, -0.5, 0.2), thing(k, 'lounger', '#F4EFE4', 0.5), k.up();
        k.at(1.8, 1.76, -1.9, 0);
        thing(k, 'parasol', '#F1D9A8', 0.55);
        k.up().box(0.6, 0.3, 0.5, '#C9CDD2', -2, 3.37, -1.8).as(M.glass).box(1.5, 0.06, 0.95, '#2E4A7A', -0.7, 3.45, -1.2, { rx: 0.2 });
      }
      break;
    }
    case 'tower': {
      // an old stone tower with a house leaning on it
      k.as(M.brick).box(2.5, 3.9, 2.5, '#D8CBB6', -0.95, 0, -0.9);
      if (some) k.box(2.8, 0.14, 2.8, '#BBAE9A', -0.95, 2.05, -0.9).box(2.9, 0.18, 2.9, '#BBAE9A', -0.95, 3.8, -0.9);
      k.as(M.tile).hip(3.3, 2.1, 3.3, roof, -0.95, 3.96, -0.9);
      k.as(M.plaster).box(2.7, 1.6, 2.4, WALL, 1.45, 0, -0.7);
      gable(k, f, 3.1, 1.25, 3, roof, WALL, 1.5, 1.6, -0.7);
      win(0.6, 0.85, -0.95, 2.55, 0.38);
      win(0.95, 0.7, 1.6, 0.55, 0.53);
      if (some) {
        door(k, f, -0.95, 0.38, '#5E4632', 0, 0, 0.8, 1.25);
        win(0.5, 0.8, 0.33, 2.7, -0.9, R);
        win(0.5, 0.8, -2.22, 2.5, -0.9, L);
        win(0.8, 0.7, 2.83, 0.55, -0.7, R);
        win(0.5, 0.8, -0.95, 2.5, -2.17, B);
      }
      if (near) {
        k.cyl(0.025, 0.03, 1, '#D8D2C8', -0.95, 6, -0.9, 5).box(0.5, 0.28, 0.02, '#D7FF3E', -0.68, 6.65, -0.9);
        for (let i = 0; i < 4; i++) k.as(M.hedge).box(0.34 - i * 0.05, 0.55, 0.08, '#6FA045', -2 + i * 0.08, 0.5 * i, 0.39);
        chimney(k, f, 2.3, 2.1, -1.2, 1);
      }
      break;
    }
    case 'treehouse': {
      k.as(M.wood).cyl(0.5, 0.9, 2.7, '#8A6448', -0.1, 0, -0.7, 9);
      if (some) k.as(M.wood).cyl(0.18, 0.3, 1.9, '#8A6448', 1, 1.3, -1.3, 6, { rz: -0.75 }).as(M.wood).cyl(0.18, 0.3, 1.9, '#8A6448', -1.2, 1.3, -1.2, 6, { rz: 0.75 });
      for (const [x, y, z, r, c] of [[2, 4.3, -1.9, 1.35, '#86BC4C'], [-2.3, 4.2, -1.9, 1.3, '#78B048'], [0.2, 4.9, -2.7, 1.5, '#94C854'], [-1.2, 5.9, -2.1, 1.05, '#A4D35C'], [1.3, 5.8, -2.3, 1.15, '#8DC350']] as const) k.as(M.leaf).ball(r, c, x, y, z, f === 2 ? 0 : 1);
      k.as(M.wood).box(4.4, 0.18, 3.5, '#B98F63', -0.1, 2.6, -0.45);
      k.as(M.wood).box(2.5, 1.55, 2.1, '#D2A876', -0.3, 2.78, -0.75);
      gable(k, f, 3.2, 1.25, 2.9, roof, '#D2A876', -0.3, 4.33, -0.75, false, M.wood);
      win(0.65, 0.65, 0.3, 3.15, 0.33);
      if (some) {
        door(k, f, -0.85, 0.33, roof, 0, 2.78, 0.6, 1.1);
        win(0.6, 0.6, 0.98, 3.15, -0.75, R);
        for (const [a, b, c, d] of [[-2.25, 1.25, 0.6, 1.25], [1.5, 1.25, 2.05, 1.25], [-2.25, 1.25, -2.25, -2.1], [2.05, 1.25, 2.05, -2.1]] as const) {
          k.as(M.wood).box(Math.max(0.07, Math.abs(c - a)), 0.07, Math.max(0.07, Math.abs(d - b)), '#8A6448', (a + c) / 2, 3.2, (b + d) / 2);
          if (near) for (let i = 0; i <= 8; i++) k.box(0.05, 0.44, 0.05, '#8A6448', a + ((c - a) * i) / 8, 2.78, b + ((d - b) * i) / 8);
        }
        for (let i = 0; i < 9; i++) k.as(M.wood).box(0.85, 0.08, 0.26, '#B98F63', 1.05, 0.24 + i * 0.29, 2.86 - i * 0.18);
      }
      if (near) for (let i = 0; i < 9; i++) k.ball(0.06, '#FFE09A', -2.2 + i * 0.53, 3.75 - Math.sin((i / 8) * Math.PI) * 0.25, 1.25, 0, { glow: 1 });
      if (near) k.cyl(0.02, 0.02, 1.7, '#C9B083', -1.7, 0.85, 0.6, 4).cyl(0.02, 0.02, 1.7, '#C9B083', -2.3, 0.85, 0.6, 4).as(M.wood).box(0.8, 0.06, 0.26, WOOD, -2, 0.8, 0.6);
      break;
    }
    case 'lighthouse': {
      k.as(M.rock).cyl(1.75, 2.1, 0.5, '#A59C90', -1, 0, -0.9, 10);
      for (let i = 0; i < 4; i++) k.as(M.plaster).cyl(1.22 - (i + 1) * 0.12, 1.22 - i * 0.12, 1.15, i % 2 ? roof : WHITE, -1, 0.5 + i * 1.15, -0.9, f === 2 ? 8 : 16);
      k.cyl(1, 1, 0.13, DARK, -1, 5.1, -0.9, 14).as(M.glass).cyl(0.52, 0.52, 0.85, '#FFE3A0', -1, 5.23, -0.9, 10, { glow: 1 }).as(M.tile).cone(0.86, 0.85, roof, -1, 6.08, -0.9, 14);
      if (near) {
        for (let i = 0; i < 12; i++) k.box(0.035, 0.36, 0.035, DARK, -1 + Math.sin(i * 0.5236) * 0.95, 5.23, -0.9 + Math.cos(i * 0.5236) * 0.95);
        k.wheel(0.95, 0.03, DARK, 0, 0, 0, 3);
      }
      k.as(M.plaster).box(2.8, 1.55, 2.3, WHITE, 1.4, 0, -0.6);
      gable(k, f, 3.2, 1.15, 2.9, roof, WHITE, 1.45, 1.55, -0.6);
      win(0.7, 0.65, 2.1, 0.55, 0.58);
      if (some) {
        door(k, f, 0.9, 0.58, '#3F659C');
        for (const y of [1.6, 3.1]) win(0.32, 0.55, -1, y, 0.24 - y * 0.02);
        win(0.8, 0.65, 2.83, 0.55, -0.6, R);
        chimney(k, f, 2.2, 1.9, -1.1, 0.95);
      }
      break;
    }
    case 'dome': {
      k.as(M.paving).cyl(2.75, 2.9, 0.4, STONE, -0.3, 0, -0.8, f === 2 ? 10 : 22).as(M.plaster).dome(2.5, WHITE, -0.3, 0.4, -0.8, f === 2 ? 10 : 22, f === 2 ? 3 : 7).as(M.glass).dome(0.75, '#CDE8F5', -0.3, 2.62, -0.8, 12, 3);
      if (some) k.cyl(0.95, 0.95, 0.12, roof, -0.3, 2.68, -0.8, 18).as(M.plaster).dome(1.15, roof, 2.35, 0, 0.7, 14, 5);
      k.as(M.plaster).box(1.15, 1.45, 1, WHITE, -0.3, 0, 1.55).box(1.3, 0.1, 1.15, roof, -0.3, 1.45, 1.55);
      if (some) door(k, f, -0.3, 2.06, roof, 0, 0, 0.7, 1.15);
      for (let i = 1; i < 8; i++) if (f < 2 || i % 3 === 1) k.as(M.glass).box(0.82, 0.72, 0.12, LIGHT, -0.3 + Math.sin(i * 0.785) * 2.26, 1.15, -0.8 + Math.cos(i * 0.785) * 2.26, { ry: i * 0.785, glow });
      if (near) {
        for (let i = 1; i < 8; i++) k.at(-0.3 + Math.sin(i * 0.785) * 2.3, 1.1, -0.8 + Math.cos(i * 0.785) * 2.3, i * 0.785).box(0.94, 0.06, 0.16, roof, 0, 0.78, 0).box(0.94, 0.06, 0.16, roof).up();
        k.cyl(0.02, 0.03, 0.9, DARK, 0.6, 2.6, -1.6, 5).ball(0.09, '#FF6A5A', 0.6, 3.5, -1.6, 1, { glow: 1 });
      }
      break;
    }
    case 'castle': {
      const S = '#D3C8B4';
      k.as(M.brick).box(4.6, 1.9, 3.6, S, 0, 0, -0.7).as(M.brick).box(2.3, 2.7, 2, '#DDD3C0', 0, 1.9, -1.1);
      for (const [x, z, h] of [[-2.3, 1.05, 2.9], [2.3, 1.05, 2.9], [-2.3, -2.45, 3.6], [2.3, -2.45, 3.6]] as const) {
        k.as(M.brick).cyl(0.72, 0.8, h, S, x, 0, z, f === 2 ? 7 : 14);
        if (some) k.as(M.brick).cyl(0.86, 0.72, 0.28, '#C3B7A2', x, h - 0.1, z, 14);
        k.as(M.tile).cone(1.02, 1.7, roof, x, h + (some ? 0.18 : 0), z, f === 2 ? 7 : 14);
        if (near) k.cyl(0.02, 0.02, 0.5, '#D8D2C8', x, h + 1.8, z, 4).box(0.32, 0.18, 0.02, roof, x + 0.17, h + 2.1, z).box(0.16, 0.5, 0.06, '#FFD79A', x, h * 0.6, z + 0.77, { glow });
      }
      if (some) for (let i = -3; i <= 3; i++) k.as(M.brick).box(0.36, 0.3, 0.26, S, i * 0.56, 1.9, 1).as(M.brick).box(0.36, 0.3, 0.26, S, i * 0.56, 1.9, -2.4);
      k.as(M.tile).hip(2.8, 1.9, 2.5, roof, 0, 4.6, -1.1);
      win(0.42, 0.85, -0.52, 3.05, -0.08);
      win(0.42, 0.85, 0.52, 3.05, -0.08);
      if (some) {
        k.as(M.brick).box(1.6, 1.7, 0.3, '#C3B7A2', 0, 0, 1.1);
        door(k, f, 0, 1.27, '#6B4A32', 0, 0, 1, 1.3);
        for (const x of [-1.35, 1.35]) win(0.4, 0.7, x, 0.75, 1.12);
      }
      if (near) for (const x of [-0.95, 0.95]) k.box(0.34, 1, 0.03, roof, x, 0.6, 1.28);
      break;
    }
    default: {
      // a cottage: plaster on a foot of stone, tiles, a porch, a dormer
      k.as(M.plaster).box(4.3, 1.75, 3, WALL, -0.1, 0, -0.9);
      if (some) k.as(M.rock).box(4.4, 0.3, 3.1, '#A79F94', -0.1, 0, -0.9);
      gable(k, f, 5, 1.85, 4, roof, WALL, -0.1, 1.75, -0.9);
      win(0.85, 0.72, -1.4, 0.62, 0.62);
      win(0.85, 0.72, 1.2, 0.62, 0.62);
      if (!some) break;
      chimney(k, f, 1.35, 2.6, -1.6, 1.35);
      win(0.8, 0.72, 2.07, 0.62, -0.9, R);
      win(0.8, 0.72, -2.27, 0.62, -0.9, L);
      win(0.8, 0.72, -0.9, 0.62, -2.42, B);
      win(0.6, 0.55, 2.24, 2.2, -0.9, R);
      door(k, f, -0.1, 0.64, roof);
      // dormer
      k.as(M.plaster).box(1, 0.75, 1.1, WALL, -0.1, 2.12, 0.12);
      gable(k, f, 1.5, 0.55, 1.35, roof, WALL, -0.1, 2.87, 0.1, true);
      win(0.55, 0.45, -0.1, 2.28, 0.7);
      // porch
      k.as(M.tile).box(1.7, 0.09, 1.1, roof, -0.1, 1.42, 1.1, { rx: 0.2 });
      for (const x of [-0.82, 0.62]) k.as(M.wood).box(0.09, 1.42, 0.09, WHITE, x, 0, 1.5);
      if (near) for (const x of [-1.4, 1.2]) {
        k.as(M.wood).box(0.95, 0.16, 0.2, WOOD, x, 0.42, 0.74);
        for (let i = 0; i < 5; i++) k.ball(0.09, ['#E45C6E', '#F4C04A', '#FFFFFF'][i % 3]!, x - 0.36 + i * 0.18, 0.62, 0.76, 0);
        for (const s of [-0.62, 0.62]) k.as(M.wood).box(0.28, 0.78, 0.05, roof, x + s, 0.6, 0.63);
      }
    }
  }
}

const PATH: Partial<Record<StyleId, number>> = { villa: -2, tower: -0.95, lighthouse: 0.9, treehouse: 1.05, dome: -0.3, castle: 0 };
const FLOWERS = ['#E45C6E', '#F4C04A', '#FFFFFF', '#B77FE0', '#F08BB0'];
/** The outline of a plot: a hedge, a white fence or a low wall with a gate at `gate`; always the same on the same plot. */
function bound(k: Kit, f: Fineness, seed: number, gate: number): void {
  if (f === 2) return;
  const kind = (seed * 5 + 2) % 7;
  const E = 3.86;
  const [h, t, c, stuff] = kind < 4 ? [0.44, 0.3, '#73A548', M.hedge] : kind < 6 ? [0.42, 0.05, WHITE, M.plain] : ([0.36, 0.2, '#C9BFAF', M.rock] as const);
  const side = (x0: number, z0: number, x1: number, z1: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.3) return;
    k.at((x0 + x1) / 2, 0.08, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0));
    if (stuff === M.plain) {
      k.box(l, 0.05, 0.04, c, 0, 0.12, 0).box(l, 0.05, 0.04, c, 0, 0.3, 0);
      if (f === 0) for (let i = 0; i <= Math.round(l / 0.27); i++) k.box(0.09, h, 0.05, c, -l / 2 + (l * i) / Math.round(l / 0.27), 0, 0);
      else for (let i = 0; i <= 5; i++) k.box(0.1, h, 0.05, c, -l / 2 + (l * i) / 5, 0, 0);
    } else k.as(stuff as Stuff).box(l, h, t as number, c);
    k.up();
  };
  side(-E, -E, E, -E);
  side(-E, -E, -E, E);
  side(E, -E, E, E);
  side(-E, E, gate - 0.62, E);
  side(gate + 0.62, E, E, E);
  if (f === 0) for (const s of [-0.62, 0.62]) k.as(M.rock).box(0.2, 0.62, 0.2, '#C9BFAF', gate + s, 0.08, E).ball(0.1, '#FFE3A8', gate + s, 0.76, E, 0, { glow: 0.9 });
}
/** Path, trees, flowers, a car: the garden of a ready-made house. */
function garden(k: Kit, f: Fineness, style: StyleId, seed: number): void {
  if (f === 2) return;
  const gate = PATH[style] ?? -0.1;
  const start = style === 'treehouse' ? 3.1 : style === 'dome' ? 2.2 : style === 'castle' ? 1.4 : 0.9;
  if (f === 0) for (let z = start; z < 3.8; z += 0.36) k.as(M.paving).box(0.86, 0.045, 0.31, PATHS, gate, 0, z + 0.1);
  else k.as(M.paving).box(0.86, 0.04, 3.9 - start, PATHS, gate, 0, (3.9 + start) / 2);
  const q = (n: number) => ((seed * 37 + n * 101) % 97) / 97;
  tree(k, f, 3 - q(1) * 0.3, -3 + q(2) * 0.4, 0.75 + q(3) * 0.3, [0, 3, 2, 1][seed % 4]!);
  if (seed % 3) tree(k, f, -3.1, 2.9 - q(4) * 0.5, 0.5 + q(5) * 0.2, [0, 2][seed % 2]!);
  const side = gate > 0.5 ? -1 : 1;
  if (style !== 'villa' && seed % 5 < 2) {
    k.as(M.paving).box(1.35, 0.035, 2.5, '#BDB6AA', side * 2.7, 0, 2.6);
    if (f === 0) car(k, side * 2.7, 2.55, Math.PI / 2, ['#E9ECEF', '#B8433A', '#3F659C', '#2B2F3A', '#D3A843'][seed % 5]!);
  } else if (f === 0 && style !== 'villa') {
    const what = (['table', 'parasol', 'lounger', 'fire'] as const)[seed % 4]!;
    k.at(side * 2.6, 0.02, 2.4, q(6) * 2);
    thing(k, what, what === 'table' ? WOOD : what === 'fire' ? '#8F8A84' : ['#E9785E', '#F1D9A8', '#5AA6C8'][seed % 3]!, 0.55);
    k.up();
  }
  if (f === 0) for (let i = 0; i < 9; i++) {
    const x = gate + (i % 2 ? 0.62 : -0.62);
    const z = Math.max(start + 0.5, 1.9) + Math.floor(i / 2) * 0.42;
    if (z < 3.7) k.ball(0.09 + q(i + 9) * 0.05, FLOWERS[(seed + i) % 5]!, x, 0.12, z, 0);
  }
}

const ready = new Map<string, Solid>();
/** A ready-made house with its garden. There are few of them (kind, roof, light, eight gardens), so each is made once and copied. */
function readyOf(style: StyleId, roof: number, lit: boolean, seed: number, f: Fineness): Solid {
  const s = f === 2 ? 0 : seed % 8;
  const key = `${style}:${roof}:${lit ? 1 : 0}:${s}:${f}:${lawn}`;
  let q = ready.get(key);
  if (!q) {
    const k = new Kit();
    base(k, f, lawn, M.grass);
    k.at(0, 0.1, 0);
    drawReady(k, style, ROOFS[roof] ?? ROOFS[0]!, lit ? 1 : 0.16, f);
    garden(k, f, style, s);
    k.up();
    bound(k, f, s, PATH[style] ?? -0.1);
    ready.set(key, (q = k.solid()));
    if (ready.size > 160) ready.delete(ready.keys().next().value!);
  }
  return q;
}
/** The ground of a plot, with a wall of stones under it where the hill falls away. */
function base(k: Kit, f: Fineness, color: string, stuff: Stuff): void {
  if (f < 2) k.as(M.rock).box(7.98, 3.2, 7.98, '#A79F94', 0, -3.16, 0);
  k.as(stuff).box(7.94, 0.1, 7.94, color);
}
/** A house with its ground, the front towards +z. */
export function drawHouse(k: Kit, look: HouseLook, seed: number, f: Fineness = 0): void {
  const mini = look.style === 'own' ? readMini(look.mini) : null;
  if (!mini?.levels.length) {
    k.put(readyOf(look.style === 'own' ? 'cottage' : look.style, look.roof, look.lit, seed, f));
    return;
  }
  base(k, f, ...groundOf(mini.ground));
  k.at(0, 0.1, 0);
  drawOwn(k, mini, look.lit ? 1 : 0.16, f);
  k.up();
  // the gate stands in front of the door
  const { x, s } = scaleOf(mini);
  const front = mini.holes.filter((h) => h.door && h.y < 1).sort((a, b) => b.z - a.z)[0];
  bound(k, f, seed, Math.max(-2.9, Math.min(2.9, front ? (front.x - x) * s : 0)));
}
const meadows = new Map<string, Solid>();
/** Ground nobody lives on: a small meadow with trees and wild flowers, so that a street is green before the first neighbour comes. */
function meadow(f: Fineness, seed: number): Solid {
  const key = `${seed % 9}:${f}:${lawn}`;
  let s = meadows.get(key);
  if (s) return s;
  const k = new Kit();
  const q = (n: number) => ((((seed % 9) + 3) * 61 + n * 47) % 89) / 89;
  const snow = lawn === LAWNS.snow;
  const kinds = snow ? [1, 1, 1] : lawn === LAWNS.blossom ? [3, 0, 3] : lawn === LAWNS.tropic || lawn === LAWNS.sun ? [4, 0, 4] : [0, 2, 1];
  // the middle stays open: that is where somebody will build
  const spots = [[-2.9, -2.7], [2.8, -3], [0.1, -3.1], [-3.1, 0.2], [3, 0.4]] as const;
  const many = 2 + (seed % 4);
  for (let i = 0; i < many; i++) {
    const [x, z] = spots[(i * 2 + seed) % 5]!;
    const size = 0.6 + q(i) * 0.45;
    const at = [x + q(i + 5) * 0.5 - 0.25, z + q(i + 9) * 0.5 - 0.25] as const;
    const kind = kinds[(i + seed) % 3]!;
    if (f < 2) tree(k, f, at[0], at[1], size, kind);
    else if (i < 4) k.as(M.leaf).ball(1.35 * size, snow ? '#8FB3A2' : kind === 3 ? '#F2A7C3' : '#7DB04A', at[0], 1.4 * size, at[1], 0);
  }
  if (f === 0 && !snow) for (let i = 0; i < 16; i++) k.ball(0.07 + q(i + 20) * 0.05, FLOWERS[(i + seed) % 5]!, -2.9 + q(i * 3 + 1) * 5.8, 0.12, -2.4 + q(i * 5 + 2) * 4.6, 0);
  if (f < 2) for (let i = 0; i < 3; i++) k.as(M.leaf).ball(0.28 + q(i + 40) * 0.16, snow ? '#C9D6D2' : '#86B24E', -3 + q(i + 44) * 6, 0.18, -2.2 + q(i + 48) * 4, 0);
  if (meadows.size > 60) meadows.clear();
  meadows.set(key, (s = k.solid()));
  return s;
}
/** Ground for sale: a meadow, four pegs with a string and a sign. */
function drawFree(k: Kit, f: Fineness, seed: number): void {
  k.put(meadow(f, seed));
  if (f === 2) return;
  // from farther away it is one with the land around it
  if (f === 0) k.as(M.grass).box(7.7, 0.07, 7.7, lawn === LAWN ? '#97BC6E' : lawn);
  k.box(0.09, 0.95, 0.09, WOOD, 0, 0, 2.9).box(1.35, 0.62, 0.07, WHITE, 0, 0.75, 2.94).box(1.35, 0.14, 0.09, '#D7FF3E', 0, 1.23, 2.94);
  if (f) return;
  const E = 3.6;
  for (const [x, z] of [[-E, -E], [E, -E], [E, E], [-E, E]] as const) k.as(M.wood).box(0.14, 0.62, 0.14, WOOD, x, 0, z);
  for (const s of [-E, E]) k.box(E * 2, 0.03, 0.03, WHITE, 0, 0.5, s).box(0.03, 0.03, E * 2, WHITE, s, 0.5, 0);
  for (const [x, w] of [[-0.3, 0.45], [0.32, 0.35]] as const) k.box(w, 0.08, 0.075, DARK, x, 0.98, 2.945);
}

/** One plot with what stands on it, in the coordinates of the world. */
export function plotSolid(k: Kit, p: Plot, s: PlotState, f: Fineness, grass = LAWN): void {
  lawn = grass;
  k.at(p.x, p.y, p.z, p.ry);
  if (s.kind === 'free') drawFree(k, f, p.no);
  else drawHouse(k, s.look, p.no, f);
  k.up();
}
/** Height a sign over this house stands at. */
export function topOf(look: Pick<HouseLook, 'style' | 'mini'>): number {
  if (look.style === 'own') {
    const m = readMini(look.mini);
    if (!m?.levels.length) return 4.4;
    return 0.8 + scaleOf(m).up * Math.max(...m.levels.map((l) => l.y + l.h + 0.4), ...m.roofs.map((r) => r.y + r.h));
  }
  return { cottage: 4.4, villa: 4.2, tower: 7.4, treehouse: 7.2, lighthouse: 7.4, dome: 4.8, castle: 7.2 }[look.style];
}
