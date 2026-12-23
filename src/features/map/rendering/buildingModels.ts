/**
 * Apartment buildings on the map: up to seven floors on one plot. Whoever founded the building chose its shape and colour, every floor its own windows and
 * balcony; an empty floor has its shutters closed. On top is a terrace for everybody. Units: 1 = one unit of the map, the plot is 8 x 8, its street in front (+z).
 */
import { BUILDING_COLOURS } from '../engine/buildings.ts';
import type { BuildingLook, FlatLook } from '../engine/buildings.ts';
import { Kit, M, type Stuff } from './kit.ts';
import { DARK, FRAME, LIGHT, pane, rail, STONE, thing, tree, WHITE, WOOD, type Fineness } from './pieces.ts';

export type { BuildingLook } from '../engine/buildings.ts';

const GROUND = 1.5;
const FLOOR = 1.2;
const BASE = 0.1;
const yOf = (floor: number): number => (floor === 0 ? 0 : GROUND + (floor - 1) * FLOOR);
/** Height a sign over the building stands at. */
export const buildingTop = (b: Pick<BuildingLook, 'floors'>): number => BASE + yOf(b.floors) + 1.9;

const mix = (a: string, b: string, t: number): string =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

/** The outline of one floor: its middle and half its size. */
interface Slab {
  x: number;
  z: number;
  w: number;
  d: number;
}
function slabOf(shape: number, i: number): Slab {
  if (shape === 1) return { x: i === 0 ? 0 : i % 2 ? 0.22 : -0.22, z: i === 0 ? -0.95 : i % 2 ? -0.75 : -0.95, w: i === 0 ? 5 : 5.4, d: 4.5 };
  if (shape === 2) return { x: 0, z: -0.85, w: 5.7, d: 4.7 };
  if (shape === 3) {
    const d = 5.1 - i * 0.24;
    return { x: 0, z: 1.6 - i * 0.24 - d / 2, w: 6.2 - i * 0.26, d };
  }
  return { x: 0, z: -0.85, w: 5.6, d: 4.7 };
}
const RADIUS = 1.35;
function rounded(s: Slab, more: number, n: number): [number, number][] {
  const [w, d, r] = [s.w / 2 + more, s.d / 2 + more, RADIUS + more];
  const out: [number, number][] = [];
  for (const [q, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]] as const) {
    for (let i = 0; i <= n; i++) {
      const a = ((q + i / n) * Math.PI) / 2;
      out.push([s.x + sx * (w - r) + Math.cos(a) * r, s.z + sz * (d - r) + Math.sin(a) * r]);
    }
  }
  return out;
}
/** The body of a floor, or a slab of it when it is `more` wide. */
function body(k: Kit, f: Fineness, shape: number, s: Slab, y: number, h: number, color: string, stuff: Stuff, more = 0): void {
  k.as(stuff);
  if (shape === 2) k.prism(rounded(s, more, f === 0 ? 5 : f === 1 ? 3 : 2), h, color, y, color, M.paving);
  else k.box(s.w + more * 2, h, s.d + more * 2, color, s.x, y, s.z);
}

/** One window in the way its floor has chosen; `shut`: nobody lives here. (x, z) on the wall, `ry` the way it looks. */
function windowOf(k: Kit, f: Fineness, kind: number, shut: boolean, w: number, x: number, y: number, z: number, ry: number, glow: number, tint: string): void {
  const [h, lift] = kind === 1 ? [0.92, 0.05] : kind === 2 ? [0.78, 0.17] : [0.68, 0.27];
  if (shut) {
    k.at(x, y + lift, z, ry).as(M.wood).box(w, h, 0.09, mix(tint, '#8C7A64', 0.45));
    if (!f) k.box(w + 0.1, 0.05, 0.13, FRAME, 0, h).box(0.02, h, 0.11, DARK).box(w + 0.12, 0.05, 0.16, FRAME, 0, -0.05, 0.01);
    k.up();
    return;
  }
  const frame = kind === 2 ? DARK : FRAME;
  pane(k, f, w, h, x, y + lift, z, ry, glow, frame);
  if (f) return;
  k.at(x, y + lift, z, ry);
  if (kind === 3) k.cyl(w / 2 + 0.06, w / 2 + 0.06, 0.12, frame, 0, h, 0.06, 14, { rx: -Math.PI / 2 }).as(M.glass).cyl(w / 2, w / 2, 0.14, LIGHT, 0, h, 0.07, 14, { rx: -Math.PI / 2, glow });
  if (kind === 4) for (const s of [-1, 1]) k.as(M.wood).box(w * 0.42, h + 0.04, 0.05, tint, s * (w * 0.71 + 0.05), -0.02, 0.03);
  k.up();
}

const BLOOM = ['#F2688C', '#F7C948', '#FF8A5B', '#FFFFFF', '#C77DFF'];
/** A balcony as its floor has chosen it: 1 iron, 2 glass, 3 full of flowers, 4 wood with an awning. (x, z): the middle of its back edge. */
function balcony(k: Kit, f: Fineness, kind: number, w: number, x: number, y: number, z: number, tint: string, seed: number): void {
  if (!kind) return;
  const d = 0.95;
  k.at(x, y, z);
  k.as(kind === 4 ? M.wood : M.plaster).box(w, 0.1, d, kind === 4 ? WOOD : '#F1EADD', 0, -0.07, d / 2);
  if (f === 2) {
    k.up();
    return;
  }
  const sides = [[-w / 2 + 0.04, 0, -w / 2 + 0.04, d - 0.04], [-w / 2 + 0.04, d - 0.04, w / 2 - 0.04, d - 0.04], [w / 2 - 0.04, d - 0.04, w / 2 - 0.04, 0]] as const;
  if (kind <= 2) for (const [a, b, c, e] of sides) rail(k, f, a, b, c, e, 0.03, 0.46, kind === 2);
  else {
    const [c, s] = kind === 3 ? [WHITE, M.plaster] : ['#C99A66', M.wood];
    k.as(s).box(w, 0.4, 0.07, c, 0, 0.03, d - 0.04).as(s).box(0.07, 0.4, d, c, -w / 2 + 0.04, 0.03, d / 2).as(s).box(0.07, 0.4, d, c, w / 2 - 0.04, 0.03, d / 2);
  }
  if (kind === 3) {
    k.as(M.leaf).box(w - 0.1, 0.17, 0.24, '#7FB24A', 0, 0.38, d + 0.03);
    if (!f) for (let i = 0; i < 9; i++) k.as(M.leaf).ball(0.085, BLOOM[(i * 3 + seed) % 5]!, -w / 2 + 0.16 + (i * (w - 0.32)) / 8, 0.55 + (i % 2) * 0.05, d + 0.08 + (i % 3) * 0.03, 0);
    if (!f) for (let i = 0; i < 4; i++) k.as(M.leaf).ball(0.12, '#8CBF55', -w / 2 + 0.3 + (i * (w - 0.6)) / 3, 0.24, d + 0.12, 0);
  }
  if (kind === 4) {
    // striped cloth against the sun
    const n = f ? 1 : 7;
    for (let i = 0; i < n; i++) k.box(w / n, 0.03, d * 1.02, i % 2 ? WHITE : tint, -w / 2 + (w * (i + 0.5)) / n, 0.88, d * 0.47, { rx: 0.24 });
  }
  if (!f) {
    if (kind === 1 || kind === 2) {
      k.cyl(0.11, 0.08, 0.2, '#C9704A', w / 2 - 0.2, 0.03, d - 0.24, 8).as(M.leaf).ball(0.17, '#6FA548', w / 2 - 0.2, 0.36, d - 0.24, 1);
      k.cyl(0.18, 0.18, 0.03, WHITE, -w / 2 + 0.42, 0.34, d * 0.5, 10).cyl(0.02, 0.02, 0.32, DARK, -w / 2 + 0.42, 0.03, d * 0.5, 5);
      for (const s of [-0.28, 0.28]) k.box(0.17, 0.2, 0.18, seed % 2 ? '#E7B45A' : '#6E93B5', -w / 2 + 0.42 + s * 0.95, 0.03, d * 0.5);
    } else k.at(0, 0.03, d * 0.45), thing(k, 'sofa', seed % 2 ? '#E9DFCC' : '#8FB0A4', 0.36), k.up();
  }
  k.up();
}

const NOBODY: FlatLook = { floor: -1, balcony: 0, windows: 0, lit: false };

function level(k: Kit, f: Fineness, b: BuildingLook, i: number, wall: string, tint: string, seed: number): void {
  const s = slabOf(b.shape, i);
  const y = yOf(i);
  const h = i === 0 ? GROUND : FLOOR;
  const own = b.flats.find((q) => q.floor === i);
  const flat = own ?? NOBODY;
  const shut = !own;
  const glow = flat.lit ? 1 : 0.16;
  const stuff = b.shape === 3 ? M.brick : M.plaster;
  const [front, back, side] = [s.z + s.d / 2, s.z - s.d / 2, s.w / 2];
  const low = i === 0;
  body(k, f, b.shape, s, y, h, low && b.shape !== 1 ? mix(wall, '#B9AE9E', 0.5) : wall, low && b.shape === 0 ? M.rock : stuff);
  // the edge between two floors
  if (f < 2) body(k, f, b.shape, s, y + h - 0.09, b.shape === 1 ? 0.16 : 0.12, b.shape === 1 ? WHITE : mix(wall, WHITE, 0.72), M.plaster, b.shape === 1 ? 0.2 : 0.09);
  // the terrace a stepped house has in front of every floor
  if (b.shape === 3 && i > 0 && f < 2) {
    k.as(M.hedge).box(s.w - 0.2, 0.2, 0.13, '#7FAF4C', 0, y, front + 0.13);
    if (!f) for (const q of [-1, 1]) k.as(M.leaf).ball(0.17, '#93C458', q * (side + 0.02), y + 0.12, front - 0.4, 0);
  }
  if (f === 2) {
    k.as(M.glass).box(s.w * 0.74, 0.55, 0.08, shut ? '#A99B88' : LIGHT, s.x, y + 0.35, front, { glow: shut ? 0 : glow });
    k.as(M.glass).box(0.08, 0.5, s.d * 0.6, shut ? '#A99B88' : LIGHT, s.x + side, y + 0.35, s.z, { glow: shut ? 0 : glow }).as(M.glass).box(0.08, 0.5, s.d * 0.6, shut ? '#A99B88' : LIGHT, s.x - side, y + 0.35, s.z, { glow: shut ? 0 : glow });
    if (flat.balcony) k.box(2.3, 0.09, 0.9, '#F1EADD', s.x - 1.2, y - 0.05, front + 0.42);
    return;
  }
  const lift = low ? 0.16 : 0;
  const kind = flat.windows;
  const wide = kind === 2;
  if (low) {
    // the entrance stands in the middle, the flat on the ground floor has the windows on both sides
    for (const q of [-1, 1]) {
      if (wide) windowOf(k, f, kind, shut, 1.3, s.x + q * 1.65, y + lift, front, 0, glow, tint);
      else for (const o of [1.25, 2.05]) windowOf(k, f, kind, shut, kind === 4 ? 0.36 : 0.52, s.x + q * o * (b.shape === 2 ? 0.86 : 1), y + lift, front, 0, glow, tint);
    }
  } else {
    // balcony on one side (the modern house changes it from floor to floor), windows on the other
    const turn = b.shape === 1 && i % 2 ? -1 : 1;
    const c = s.x - turn * (b.shape === 2 ? 0.88 : 1.2);
    if (flat.balcony) {
      windowOf(k, f, 1, shut, 0.62, c - 0.42, y, front, 0, glow, tint);
      windowOf(k, f, 1, shut, 0.62, c + 0.42, y, front, 0, glow, tint);
      balcony(k, f, flat.balcony, b.shape === 2 ? 2 : 2.4, c, y, front, tint, seed + i);
    } else if (wide) windowOf(k, f, kind, shut, 1.5, c, y, front, 0, glow, tint);
    else for (const o of [-0.45, 0.45]) windowOf(k, f, kind, shut, kind === 4 ? 0.4 : 0.56, c + o, y, front, 0, glow, tint);
    const e = s.x + turn * (b.shape === 2 ? 0.88 : 1.25);
    if (wide) windowOf(k, f, kind, shut, 1.5, e, y, front, 0, glow, tint);
    else for (const o of [-0.45, 0.45]) windowOf(k, f, kind, shut, kind === 4 ? 0.4 : 0.56, e + o, y, front, 0, glow, tint);
  }
  const o = b.shape === 2 ? 0.52 : 1.25;
  for (const q of [-1, 1]) {
    if (wide) windowOf(k, f, kind, shut, 1.7, s.x + q * side, y + lift, s.z, (q * Math.PI) / 2, glow, tint);
    else for (const m of [-o, o]) windowOf(k, f, kind, shut, 0.56, s.x + q * side, y + lift, s.z + m, (q * Math.PI) / 2, glow, tint);
  }
  // the back: the same windows with a plain frame
  for (const m of [-1.3, 1.3]) {
    const [x, w] = [s.x + m * (b.shape === 2 ? 0.75 : 1), wide ? 1.4 : 0.6];
    if (!f && !shut) k.box(w + 0.13, wide ? 0.91 : 0.81, 0.07, wide ? DARK : FRAME, x, y + lift + (wide ? 0.105 : 0.205), back);
    windowOf(k, 1, wide ? 2 : 0, shut, w, x, y + lift, back, Math.PI, glow, tint);
  }
}

/** The terrace on the roof that belongs to everybody who lives there. */
function terrace(k: Kit, f: Fineness, b: BuildingLook, wall: string, tint: string, seed: number): void {
  const s = slabOf(b.shape, Math.max(0, b.floors - 1));
  const y = yOf(b.floors);
  const [w, d] = [s.w / 2, s.d / 2];
  k.at(s.x, y, s.z);
  const cut = b.shape === 2 ? 0.75 : 0.22;
  k.as(M.wood).box(s.w - cut * 2, 0.11, s.d - cut * 2, '#C39A6E');
  // the stairs come out here
  k.as(b.shape === 3 ? M.brick : M.plaster).box(1.5, 0.95, 1.2, wall, w - 1.25, 0, -d + 0.95);
  if (b.shape === 0) k.as(M.tile).hip(1.9, 0.6, 1.6, mix(tint, '#8A4A38', 0.35), w - 1.25, 0.95, -d + 0.95);
  else k.box(1.7, 0.08, 1.4, WHITE, w - 1.25, 0.95, -d + 0.95);
  if (f === 2) {
    k.up();
    return;
  }
  k.as(M.wood).box(0.46, 0.76, 0.05, tint, w - 1.25, 0.05, -d + 1.56);
  if (b.shape === 2) {
    const p = rounded({ ...s, x: 0, z: 0 }, -0.08, 4);
    p.forEach((q, i) => rail(k, f, q[0], q[1], p[(i + 1) % p.length]![0], p[(i + 1) % p.length]![1], 0.05, 0.42, false));
  } else {
    const [a, c] = [w - 0.1, d - 0.1];
    if (b.shape === 0) {
      for (const [x, z, l, t] of [[0, c, s.w, 0.14], [0, -c, s.w, 0.14], [a, 0, 0.14, s.d], [-a, 0, 0.14, s.d]] as const) k.as(M.plaster).box(l, 0.36, t, mix(wall, WHITE, 0.72), x, 0, z);
    } else for (const [x1, z1, x2, z2] of [[-a, c, a, c], [a, c, a, -c], [a, -c, -a, -c], [-a, -c, -a, c]] as const) rail(k, f, x1, z1, x2, z2, 0.05, 0.42, b.shape === 1);
  }
  k.at(-w + 1.35, 0.07, 0.35, 0.3);
  thing(k, 'parasol', tint, 0.5);
  k.up();
  if (f) {
    k.up();
    return;
  }
  for (const [x, a] of [[-w + 1, 0.1], [-w + 1.75, -0.1]] as const) k.at(x, 0.07, 0.85, a + Math.PI), thing(k, 'lounger', '#F6F0E4', 0.42), k.up();
  k.at(0.95, 0.07, 0.85);
  thing(k, 'table', '#B98655', 0.42);
  k.up();
  for (const [x, z] of [[-w + 0.5, -d + 0.55], [-0.3, -d + 0.5], [w - 0.55, d - 0.6]] as const) k.as(M.wood).box(0.44, 0.24, 0.44, '#8F6B4B', x, 0.07, z), tree(k, 0, x, z, 0.34, seed % 3 === 0 ? 3 : 0, 0.25);
  // a string of lights over the table
  for (const [x, z] of [[0.1, 1.55], [1.9, 1.55], [0.1, 0.1], [1.9, 0.1]] as const) k.cyl(0.02, 0.025, 1, DARK, x, 0.05, z, 5);
  for (const z of [1.55, 0.1]) for (let i = 1; i < 6; i++) k.ball(0.045, '#FFE2A0', 0.1 + i * 0.3, 1.02 - Math.sin((i / 6) * Math.PI) * 0.16, z, 0, { glow: 1 });
  k.up();
}

export function drawBuilding(k: Kit, b: BuildingLook, seed: number, f: Fineness, grass: string): void {
  const [wall, tint] = BUILDING_COLOURS[b.colour] ?? BUILDING_COLOURS[0]!;
  const s = slabOf(b.shape, 0);
  const front = s.z + s.d / 2;
  if (f < 2) k.as(M.rock).box(7.98, 3.2, 7.98, '#A79F94', 0, -3.16, 0);
  k.as(M.grass).box(7.94, BASE, 7.94, grass);
  if (f < 2) {
    // the yard: a way to the door, hedges, two trees
    k.as(M.paving).box(1.7, 0.03, 3.85 - front, '#DCD2C1', 0, BASE, (3.85 + front) / 2).as(M.paving).box(6.6, 0.025, 0.75, '#DCD2C1', 0, BASE, front + 0.45);
    for (const q of [-1, 1]) {
      k.as(M.hedge).box(2.75, 0.36, 0.26, '#6FA045', q * 2.32, BASE, 3.62).as(M.hedge).box(0.26, 0.36, 7.1, '#6FA045', q * 3.68, BASE, 0.05);
      tree(k, f, q * 3, 2.75, 0.62, (seed + (q > 0 ? 1 : 0)) % 4 === 3 ? 3 : (seed + (q > 0 ? 1 : 0)) % 3);
    }
    k.as(M.hedge).box(7.1, 0.36, 0.26, '#6FA045', 0, BASE, -3.65);
  }
  k.at(0, BASE, 0);
  for (let i = 0; i < b.floors; i++) level(k, f, b, i, wall, tint, seed);
  terrace(k, f, b, wall, tint, seed);
  // the entrance: a wide door under a roof, light above it, the bells beside it
  k.at(0, 0, front);
  k.as(M.wood).box(0.86, 1.12, 0.1, mix(tint, '#3A2E28', 0.35)).as(M.glass).box(0.5, 0.86, 0.14, LIGHT, 0, 0.14, 0, { glow: 0.9 });
  if (f < 2) {
    k.as(M.plaster).box(1.7, 0.09, 0.85, tint, 0, 1.2, 0.42);
    if (!f) {
      k.box(1.5, 0.03, 0.6, '#FFE9BE', 0, 1.17, 0.42, { glow: 1 }).box(0.03, 0.86, 0.17, FRAME).box(0.98, 0.07, 0.14, FRAME, 0, 1.11).as(M.paving).box(1.4, 0.07, 0.6, STONE, 0, 0, 0.3);
      for (const q of [-1, 1]) k.cyl(0.03, 0.03, 1.2, DARK, q * 0.76, 0, 0.76, 6).cyl(0.2, 0.15, 0.3, '#C9704A', q * 0.68, 0.03, 0.62, 9).as(M.leaf).ball(0.26, '#6FA548', q * 0.68, 0.5, 0.62, 1);
      // one bell for every floor
      k.box(0.17, 0.42, 0.05, '#C9CED4', 0.6, 0.48, 0.03);
      for (let i = 0; i < b.floors; i++) k.box(0.1, 0.034, 0.03, b.flats.some((q) => q.floor === i) ? '#FFE7AE' : '#7D8590', 0.6, 0.51 + i * 0.052, 0.055, { glow: b.flats.some((q) => q.floor === i) ? 1 : 0 });
    }
    if (b.community) {
      // the house of a community: its emblem over the door and two banners beside it
      k.cyl(0.3, 0.3, 0.07, WHITE, 0, 1.66, 0.1, 20, { rx: -Math.PI / 2 }).cyl(0.23, 0.23, 0.09, tint, 0, 1.66, 0.11, 20, { rx: -Math.PI / 2, glow: 0.8 });
      if (!f) for (let i = 0; i < 5; i++) k.box(0.05, 0.13, 0.03, WHITE, Math.sin(i * 1.257) * 0.09, 1.6 + Math.cos(i * 1.257) * 0.09, 0.15, { rz: -i * 1.257, glow: 1 });
      for (const q of [-1, 1]) k.cyl(0.03, 0.035, 2.5, '#D8D2C8', q * 1.15, 0, 1, 6).box(0.5, 1.15, 0.03, tint, q * 1.15 + 0.28, 1.25, 1).box(0.5, 0.12, 0.035, WHITE, q * 1.15 + 0.28, 1.5, 1);
    }
  }
  k.up().up();
}
