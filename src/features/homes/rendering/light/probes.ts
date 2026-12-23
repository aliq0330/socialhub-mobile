/**
 * Where the light is remembered: every room (and the garden) has its own small grid of points, each with the light that arrives from six sides. A room of its own
 * means that light never leaks through a wall. This file lays the grids out in one picture and writes the table of rooms the shaders read. Pure numbers.
 */
import { finishOf, isOn, PIECES } from '../../engine/catalog.ts';
import { albedoOf, rgbOf } from '../../engine/finishes.ts';
import { boundsOf, turn } from '../../engine/geom.ts';
import { roomAt, type Plan, type Room } from '../../engine/plan.ts';
import { elevation, type HomeDoc, type Item } from '../../engine/types.ts';
import { finish, type Steps } from '../../geometry/steps.ts';
import { AIR, voxelAt, type Voxels } from './voxels.ts';

/** Texels of a room in the table: grid (3), colours (3), lamps (2 each). */
export const ROOM_TEXELS = 34;
export const ROOM_LAMPS = 6;
export const GARDEN_LAMPS = 14;
export const ATLAS_WIDTH = 512;
export const SIDES = 6;

export interface Grid {
  room: number;
  /** First point and distance between points. */
  origin: [number, number, number];
  step: [number, number, number];
  n: [number, number, number];
  /** Place in the picture; the block is 6 nx wide and ny nz high. */
  x: number;
  y: number;
}

export interface Probes {
  grids: Grid[];
  height: number;
  /** For every point the cube it stands in (never inside something solid): RGBA8, ATLAS_WIDTH / 6 wide. */
  cells: Uint8Array;
  cellsWidth: number;
}

const count = (len: number, want: number, max: number) => Math.max(2, Math.min(max, Math.round(len / want) + 1));

export const layProbes = (doc: HomeDoc, plans: readonly Plan[], v: Voxels, fine: number): Probes => finish(probeSteps(doc, plans, v, fine));

export function* probeSteps(doc: HomeDoc, plans: readonly Plan[], v: Voxels, fine: number): Steps<Probes> {
  const grids: Grid[] = [];
  const add = (room: number, lo: [number, number, number], hi: [number, number, number], n: [number, number, number]) => {
    grids.push({ room, origin: lo, step: [0, 1, 2].map((i) => Math.max(0.05, (hi[i]! - lo[i]!) / (n[i]! - 1))) as [number, number, number], n, x: 0, y: 0 });
  };
  const hx = v.x0 + v.nx * v.cell;
  const hz = v.z0 + v.nz * v.cell;
  const hy = v.y0 + v.ny * v.cell;
  add(0, [v.x0 + 0.3, 0.3, v.z0 + 0.3], [hx - 0.3, hy - 0.3, hz - 0.3], [count(hx - v.x0, 1.5, 20), count(hy, 1.6, 6), count(hz - v.z0, 1.5, 20)]);
  for (const p of plans) {
    const e = elevation(doc, p.level);
    const h = doc.levels[p.level]!;
    for (const r of p.rooms) {
      const b = boundsOf(r.poly);
      add(r.no, [b.x0 + 0.13, e + 0.15, b.z0 + 0.13], [b.x1 - 0.13, e + h - 0.15, b.z1 - 0.13], [count(b.x1 - b.x0, fine, 14), count(h, 0.8, 6), count(b.z1 - b.z0, fine, 14)]);
    }
  }
  // shelves, tallest first
  let x = 0;
  let y = 0;
  let row = 0;
  for (const g of [...grids].sort((a, c) => c.n[1] * c.n[2] - a.n[1] * a.n[2])) {
    const w = g.n[0] * SIDES;
    const h = g.n[1] * g.n[2];
    if (x + w > ATLAS_WIDTH - 2) {
      x = 0;
      y += row;
      row = 0;
    }
    g.x = x;
    g.y = y;
    x += w;
    row = Math.max(row, h);
  }
  const height = Math.max(4, y + row);
  const cellsWidth = Math.ceil(ATLAS_WIDTH / SIDES);
  const cells = new Uint8Array(cellsWidth * height * 4);
  for (const g of grids) {
    yield;
    for (let j = 0; j < g.n[1]; j++) for (let k = 0; k < g.n[2]; k++) for (let i = 0; i < g.n[0]; i++) {
      const c = free(v, g.room, g.origin[0] + i * g.step[0], g.origin[1] + j * g.step[1], g.origin[2] + k * g.step[2], g.room ? 5 : 3);
      const o = ((g.y + j * g.n[2] + k) * cellsWidth + g.x / SIDES + i) * 4;
      cells[o] = c?.[0] ?? 0;
      cells[o + 1] = c?.[1] ?? 0;
      cells[o + 2] = c?.[2] ?? 0;
      cells[o + 3] = c ? 255 : 0;
    }
  }
  return { grids, height, cells, cellsWidth };
}

/** The cubes around one, nearest first: ring by ring, and by distance within a ring. */
const ringsOf = (reach: number): Int8Array => {
  const list: [number, number, number, number][] = [];
  for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) for (let i = -reach; i <= reach; i++) list.push([i, j, k, Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) * 1000 + i * i + j * j + k * k]);
  return Int8Array.from(list.sort((a, b) => a[3] - b[3]).flatMap((c) => [c[0], c[1], c[2]]));
};
const RINGS = new Map<number, Int8Array>();

/** The nearest cube of air that belongs to the room. */
function free(v: Voxels, room: number, x: number, y: number, z: number, reach: number): [number, number, number] | null {
  const cx = Math.min(v.nx - 1, Math.max(0, Math.floor((x - v.x0) / v.cell)));
  const cy = Math.min(v.ny - 1, Math.max(0, Math.floor((y - v.y0) / v.cell)));
  const cz = Math.min(v.nz - 1, Math.max(0, Math.floor((z - v.z0) / v.cell)));
  let rings = RINGS.get(reach);
  if (!rings) RINGS.set(reach, (rings = ringsOf(reach)));
  const { nx, ny, nz, data } = v;
  for (let q = 0; q < rings.length; q += 3) {
    const a = cx + rings[q]!;
    const b = cy + rings[q + 1]!;
    const c = cz + rings[q + 2]!;
    if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
    const o = voxelAt(v, a, b, c);
    if (data[o + 3] === AIR && data[o] === room) return [a, b, c];
  }
  return null;
}

export interface Lamp {
  room: number;
  p: [number, number, number];
  /** Radius of the glowing part: softens the light close by. */
  r: number;
  c: [number, number, number];
}

/** Lamps, screens and fires that are switched on, in the room they stand in. */
export function lampsOf(doc: HomeDoc, plans: readonly Plan[], on: (i: Item) => boolean = isOn): Lamp[] {
  const out: Lamp[] = [];
  for (const i of doc.items) {
    const p = PIECES[i.k]!;
    const glow = p.light ?? (p.screen && (p.act === 'tv' || p.act === 'pc') ? ([0, (p.min[1] + p.max[1]) / 2, p.screen[2] + 0.35, 0.4, '#a9c4ff', Math.min(1.2, p.screen[0] * p.screen[1] * 0.8)] as const) : null);
    if (!glow || !on(i)) continue;
    const q = turn(glow[0] * i.s, glow[2] * i.s, i.r);
    const x = i.x + q[0];
    const z = i.z + q[1];
    const own = p.slots.light ? rgbOf(finishOf(i, 'light').c) : null;
    const full = own ?? rgbOf(glow[4]);
    // lamplight looks warm by itself next to daylight: half of its colour is enough
    const g = (full[0] + full[1] + full[2]) / 3;
    const c = full.map((v) => 0.4 * (0.55 * v + 0.45 * g));
    const room = roomAt(plans[i.l], x, z) ?? roomAt(plans[i.l], i.x, i.z);
    out.push({ room: room?.no ?? 0, p: [x, elevation(doc, i.l) + i.y + glow[1] * i.s, z], r: Math.max(0.12, glow[3] * i.s), c: [c[0]! * glow[5], c[1]! * glow[5], c[2]! * glow[5]] });
  }
  return out;
}

const power = (l: Lamp) => l.c[0] + l.c[1] + l.c[2];

/** Joins the closest lamps until so many are left: a row of spots becomes a few wider lights of the same strength. */
export function fewer(lamps: readonly Lamp[], max: number): Lamp[] {
  const out = lamps.map((l) => ({ ...l }));
  while (out.length > max) {
    let bi = 0;
    let bj = 1;
    let best = Infinity;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i]!.p;
      const b = out[j]!.p;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * (0.3 + Math.min(power(out[i]!), power(out[j]!)));
      if (d < best) {
        best = d;
        bi = i;
        bj = j;
      }
    }
    const a = out[bi]!;
    const b = out[bj]!;
    const w = power(a) / (power(a) + power(b) || 1);
    const gap = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
    out.splice(bj, 1);
    out[bi] = { room: a.room, p: [0, 1, 2].map((k) => a.p[k]! * w + b.p[k]! * (1 - w)) as Lamp['p'], r: Math.max(a.r, b.r, gap * 0.45), c: [a.c[0] + b.c[0], a.c[1] + b.c[1], a.c[2] + b.c[2]] };
  }
  return out;
}

/** The table of rooms (RGBA float, ROOM_TEXELS wide, one line per room). A room that is new and has no grid yet looks like the garden until its light is laid out. `most`: lamps per room that the materials count; close ones are joined. */
export function roomTable(doc: HomeDoc, plans: readonly Plan[], probes: Probes, lamps: readonly Lamp[], most = GARDEN_LAMPS): { data: Float32Array; rows: number } {
  const known = Math.max(...probes.grids.map((g) => g.room)) + 1;
  const rows = Math.max(known, ...plans.flatMap((p) => p.rooms.map((r) => r.no + 1)));
  const data = new Float32Array(rows * ROOM_TEXELS * 4);
  const put = (room: number, t: number, v: readonly number[]) => data.set(v, (room * ROOM_TEXELS + t) * 4);
  const rooms = new Map<number, { r: Room; p: Plan }>();
  for (const p of plans) for (const r of p.rooms) rooms.set(r.no, { r, p });
  for (const g of probes.grids) {
    const list = fewer(lamps.filter((l) => l.room === g.room), Math.min(most, g.room ? ROOM_LAMPS : GARDEN_LAMPS));
    put(g.room, 0, [...g.origin, g.x]);
    put(g.room, 1, [1 / g.step[0], 1 / g.step[1], 1 / g.step[2], g.y]);
    put(g.room, 2, [...g.n, list.length]);
    const own = rooms.get(g.room);
    const mean = (f: { s: string; c: string }[]) => f.reduce((s, x) => albedoOf(x).map((c, i) => s[i]! + c / f.length), [0, 0, 0]);
    const walls = own ? own.r.sides.map((i) => own.p.sides[i]!).map((s) => (s.a ? s.wall.fa : s.wall.fb)) : plans.flatMap((p) => p.sides.filter((s) => s.room < 0).map((s) => (s.a ? s.wall.fa : s.wall.fb)));
    put(g.room, 3, walls.length ? mean(walls) : [0.6, 0.6, 0.6]);
    put(g.room, 4, albedoOf(own ? (own.r.info?.floor ?? { s: 'concrete', c: '#ffffff' }) : doc.plot.f));
    put(g.room, 5, albedoOf(own ? (own.r.info?.ceil ?? { s: 'paint', c: '#ffffff' }) : doc.shell.edge));
    list.forEach((l, i) => {
      put(g.room, 6 + i * 2, [...l.p, l.r]);
      put(g.room, 7 + i * 2, [...l.c, 0]);
    });
  }
  for (let r = known; r < rows; r++) data.copyWithin(r * ROOM_TEXELS * 4, 0, ROOM_TEXELS * 4);
  return { data, rows };
}
