import { islandSpot, islandAt, VENUE_SPOTS, type Island } from '../engine/layout.ts';
import { clamp, coastHomes, coastMain, dice, heightHomes, heightMain, hillMain, ripple } from '../engine/terrain.ts';
import { Kit, type Solid } from './kit.ts';
import { drawVenue } from './venueModels.ts';

const ROAD = '#DCD3F5';
const PAINT = ['#FF5C6A', '#7A4DFF', '#FF8E42', '#22B5A0', '#2C6BE8', '#FFC93A'] as const;
const hex = (r: number, g: number, b: number): string => `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;

/** Ground of an island as triangles, coloured by height. `x`, `z`: its size. */
function* ground(k: Kit, w: number, d: number, step: number, height: (x: number, z: number) => number, color: (x: number, y: number, z: number) => string): Generator<void> {
  const nx = Math.round(w / step);
  const nz = Math.round(d / step);
  const row = (j: number) => {
    const z = (j / nz - 0.5) * d;
    return Array.from({ length: nx + 1 }, (_, i) => {
      const x = (i / nx - 0.5) * w;
      return [x, height(x, z), z] as const;
    });
  };
  let a = row(0);
  const tri = (p: readonly [number, number, number], q: readonly [number, number, number], r: readonly [number, number, number]) => {
    const y = (p[1] + q[1] + r[1]) / 3;
    if (y > -4.9) k.face(color((p[0] + q[0] + r[0]) / 3, y, (p[2] + q[2] + r[2]) / 3), p, q, r);
  };
  for (let j = 0; j < nz; j++) {
    const b = row(j + 1);
    for (let i = 0; i < nx; i++) {
      const [p, q, r, s] = [a[i]!, a[i + 1]!, b[i]!, b[i + 1]!];
      if ((i + j) % 2) {
        tri(p, r, q);
        tri(q, r, s);
      } else {
        tri(p, r, s);
        tri(p, s, q);
      }
    }
    a = b;
    if (j % 12 === 11) yield;
  }
}

const water = (y: number): string | null => (y < -2.6 ? '#6E7BEA' : y < -1.3 ? '#8FC3F2' : y < -0.02 ? '#FFE2B0' : null);
function grass(x: number, z: number, soft: number): string {
  const v = 1 + ripple(x * 2, z * 2) * 0.022;
  return soft ? hex(150 * v, 203 * v, 168 * v) : hex(125 * v, 208 * v, 138 * v);
}

function road(k: Kit, x: number, z: number, w: number, d: number): void {
  k.box(w, 0.12, d, ROAD, x, -0.02, z);
  if (w > d) for (let i = -w / 2 + 2; i < w / 2 - 1; i += 4) k.box(1.6, 0.02, 0.16, '#FFFFFF', x + i, 0.1, z);
}

/** The main island, piece by piece: every `yield` is a chance to draw a picture in between. */
function* mainIsland(): Generator<void, Solid> {
  const k = new Kit();
  yield* ground(k, 240, 197, 2, heightMain, (x, y, z) => {
    if (x > 76 && y > -1 && y < 1 && Math.abs(z) < 24) return '#FFE2B0';
    return water(y) ?? (y > 10.5 ? '#FFFFFF' : y > 5 ? '#A99AC9' : grass(x, z, 0));
  });
  for (const [x, z, w, d] of [[-3, 0, 158, 4], [-26.5, 25, 111, 3.4], [28, 25, 6, 3.3], [44, 25, 40, 3.4], [0, 43, 116, 3], [0, 64.5, 116, 2.6], [0, -24.5, 104, 3], [50, -41, 44, 3]] as const) road(k, x, z, w, d);
  for (const [x, z, d] of [[0, 21, 90], [-51.5, 0, 50], [49, 0, 50], [27, -33, 17], [-26.5, 0, 50], [24.5, 0, 50], [-59, 45, 41], [58, 45, 41]] as const) k.box(3, 0.12, d, ROAD, x, -0.02, z);
  yield;
  for (const v of VENUE_SPOTS) {
    if (!['park', 'park-evening', 'beach', 'stadium'].includes(v.id)) k.box(18, 0.1, 17, v.x < 0 ? '#CDEBC4' : '#E9E1FA', v.x, 0, v.z);
    k.at(v.x, 0.1, v.z, v.ry);
    drawVenue(k, v.id);
    k.up();
    yield;
  }
  const r = dice(7);
  const taken = (x: number, z: number) =>
    coastMain(x, z) > 0.92 || hillMain(x, z) > 8 || (x > -62 && x < 72 && z > -27 && z < 67) || (x < -56 && Math.abs(z) < 27) || (x > 72 && Math.abs(z) < 22) || (x > -32 && x < 77 && z < -23 && z > -54);
  for (let i = 0; i < 820; i++) {
    const x = r() * 200 - 100;
    const z = r() * 156 - 78;
    if (!taken(x, z)) k.tree(x, z, 0.9 + r() * 0.9, hillMain(x, z) > 1 ? 1 : i % 7 === 0 ? 3 : i % 3 ? 0 : 1, hillMain(x, z) - 0.1);
    if (i % 200 === 199) yield;
  }
  for (let i = -60; i < 72; i += 8.5) for (const z of [-3, 3]) if (Math.abs(i % 25) > 3) k.tree(i, z, 0.6, 2);
  for (const v of VENUE_SPOTS) if (Math.abs(v.z) < 16 && Math.abs(v.x) < 65) for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.tree(v.x + sx * 7.9, v.z + sz * 7.3, 0.7, sx > 0 && sz > 0 ? 3 : 0);
  // the lighthouse and the pier
  k.at(-88, 0, 45).cyl(1.3, 2, 9, '#FFFFFF').cyl(1.55, 1.7, 1.6, '#FF5C6A', 0, 3).cyl(1.2, 1.2, 1.4, '#FFE27A', 0, 9, 0, 10, { glow: 1 }).cone(1.6, 1.4, '#FF5C6A', 0, 10.4, 0, 10).up();
  k.box(22, 0.4, 2.4, '#B98662', 103, -0.4, 12);
  return k.solid();
}

/** An island of homes, around its own middle. `soon`: not open yet, so without roads and paler. */
function* homesIsland(is: Island, soon: boolean): Generator<void, Solid> {
  const k = new Kit();
  const n = is.n;
  yield* ground(k, 164, 138, 3, (x, z) => heightHomes(x, z, n), (x, y, z) => water(y) ?? grass(x, z, soon ? 1 : 0));
  if (!soon) {
    for (const z of [-14, 14]) road(k, 0, z, 106, 3);
    for (const z of [-36, 36]) road(k, 0, z, 62, 3);
    for (const [x, d] of [[-6.5, 72], [6.5, 72]] as const) k.box(3, 0.12, d, ROAD, x, -0.02, 0);
    for (const x of [-51.5, 51.5]) k.box(3, 0.12, 31, ROAD, x, -0.02, 0);
    k.box(10, 0.1, 25, '#A4E596').cyl(2.4, 2.4, 0.5, '#E7E0F2', 0, 0, 0, 14).cyl(2, 2, 0.08, '#4FC3F5', 0, 0.48, 0, 14).cyl(0.3, 0.45, 1.5, '#FFFFFF', 0, 0, 0, 8);
    for (const z of [-9, 9]) for (const x of [-3, 3]) k.tree(x, z, 0.9, 3);
  }
  const r = dice(100 + n);
  const free = (x: number, z: number) => coastHomes(x, z, n) < 0.9 && !(!soon && Math.abs(x) < 55 && Math.abs(z) < 26) && !(!soon && Math.abs(x) < 33 && Math.abs(z) < 48);
  for (let i = 0; i < 260; i++) {
    const x = r() * 132 - 66;
    const z = r() * 110 - 55;
    if (free(x, z)) k.tree(x, z, 0.8 + r() * 0.8, i % 6 === 0 ? 3 : i % 3 ? 0 : 1, -0.05);
    if (i % 100 === 99) yield;
  }
  return k.solid();
}

// made once and kept: the map opens at once the next time
const kept = new Map<string, Solid>();
/** The solid of an island (around `islandSpot(n)`), made in small steps. */
export function* islandSolid(n: number, soon: boolean): Generator<void, Solid> {
  const key = `${n}${soon ? '?' : ''}`;
  let s = kept.get(key);
  if (!s) {
    s = n <= 1 ? yield* mainIsland() : yield* homesIsland(islandAt(n), soon);
    kept.set(key, s);
  }
  return s;
}
export { islandSpot };

/** The people who are in the venues now, as small figures in front of them (at most eight each). */
export function peopleSolid(people: Readonly<Record<string, number>>): Solid {
  const k = new Kit();
  for (const v of VENUE_SPOTS) {
    const r = dice(v.x * 31 + v.z * 7 + 4000);
    for (let i = 0; i < Math.min(8, people[v.id] ?? 0); i++) {
      const x = v.x + (r() - 0.5) * 12;
      const z = v.z + v.size * 0.72 + r() * 1.8;
      k.cyl(0.2, 0.28, 0.75, PAINT[i % 6]!, x, 0.1, z, 7).ball(0.24, ['#F2C6A0', '#C98E63', '#8A5A3C'][i % 3]!, x, 1.05, z, 1);
    }
  }
  return k.solid();
}

export function cloudSolid(): Solid {
  const k = new Kit();
  for (const [x, y, z, r] of [[0, 0, 0, 5], [5, -0.6, 1, 3.8], [-5, -0.8, 0.5, 3.6], [1.5, 1.8, -1, 3.6]] as const) k.ball(r, '#FFFFFF', x, y, z, 1);
  return k.solid();
}
export function boatSolid(): Solid {
  return new Kit().box(5, 1, 2, '#FFFFFF').box(2.2, 1, 1.4, '#FF7F4F', -0.5, 1).cyl(0.08, 0.08, 4, '#FFFFFF', 1.2, 0.8, 0, 5).box(0.05, 2.4, 1.8, '#D7FF3E', 1.2, 2, 0.95).solid();
}
export const carSolid = (i: number): Solid => new Kit().box(1.9, 0.55, 1, PAINT[i % 6]!, 0, 0.2).box(1.1, 0.45, 0.85, '#FFFFFF', -0.1, 0.75).solid();
