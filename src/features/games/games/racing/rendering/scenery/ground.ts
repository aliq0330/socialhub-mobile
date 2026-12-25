import { hash01, mix, smooth } from '../../engine/math.ts';
import type { TrackDef } from '../../engine/tracks';
import type { Track } from '../../engine/trackGeometry';

/**
 * The land around a circuit as pure functions: which piece of road is nearest, how high the ground is, where water stands. Everything
 * beside the road (models, plants, people, water) asks here, so nothing floats and nothing stands on the road.
 */

export interface Near {
  /** Track sample and distance from its centre line (m). */
  i: number;
  d: number;
}
export type NearestFn = (x: number, z: number) => Near;

/** Nearest centre-line sample: a grid of samples first (thousands of questions while a world is built), the whole lap where it is empty. */
export function makeNearest(track: Track): NearestFn {
  const cell = 40;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cz: number) => (cx + 500) * 1000 + cz + 500;
  for (let i = 0; i < track.n; i += 3) {
    const k = key(Math.floor(track.x[i]! / cell), Math.floor(track.z[i]! / cell));
    const list = grid.get(k);
    if (list) list.push(i);
    else grid.set(k, [i]);
  }
  return (x, z) => {
    let bi = 0,
      bd = Infinity;
    const test = (i: number) => {
      const d = (track.x[i]! - x) ** 2 + (track.z[i]! - z) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    };
    const cx = Math.floor(x / cell),
      cz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of grid.get(key(cx + a, cz + b)) ?? []) test(i);
    if (bd > cell * cell) for (let i = 0; i < track.n; i += 6) test(i);
    const at = bi;
    for (let o = -5; o <= 5; o++) test((at + o + track.n) % track.n);
    return { i: bi, d: Math.sqrt(bd) };
  };
}

/** Value noise on the CPU (same idea as the shader one). */
export function vnoise(x: number, z: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const fx = x - ix,
    fz = z - iz;
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  const h = (a: number, b: number) => hash01(a * 157.31 + b * 113.97);
  return mix(mix(h(ix, iz), h(ix + 1, iz), u), mix(h(ix, iz + 1), h(ix + 1, iz + 1), u), v);
}
export const fbm = (x: number, z: number): number => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;

/** A sheet of water: its level and the rectangle it may fill (it shows only where the ground is lower). */
export interface WaterSpec {
  kind: 'sea' | 'lake' | 'river';
  level: number;
  minx: number;
  maxx: number;
  minz: number;
  maxz: number;
}

/** The river of the canyon, under both bridges, and the stream valley of the forest. */
const CANYON_RIVER: readonly (readonly [number, number])[] = [[250, 900], [290, 560], [300, 265], [325, 60], [385, -110], [445, -265], [470, -430], [560, -800]];
const FOREST_LAKE = { x: 235, z: 40, r: 78 };
const DESERT_OASIS = { x: 330, z: 190, r: 62 };
function lineDistance(line: readonly (readonly [number, number])[], x: number, z: number): number {
  let best = Infinity;
  for (let k = 0; k < line.length - 1; k++) {
    const [ax, az] = line[k]!,
      [bx, bz] = line[k + 1]!;
    const dx = bx - ax,
      dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

export interface Land {
  nearest: NearestFn;
  heightAt(x: number, z: number): number;
  /** Whether (x, z) is inside the loop of the circuit. */
  insideLoop(x: number, z: number): boolean;
  water: WaterSpec[];
  /** Middle of the lake or oasis; the river's course. */
  lake: { x: number; z: number; r: number } | null;
  river: readonly (readonly [number, number])[] | null;
}

export const RIVER_LEVEL = -16;

export function makeLand(def: TrackDef, track: Track): Land {
  const kind = def.look.kind;
  const nearest = makeNearest(track);
  let area = 0;
  for (let i = 0; i < track.n; i++) {
    const j = (i + 1) % track.n;
    area += track.x[i]! * track.z[j]! - track.x[j]! * track.z[i]!;
  }
  const insideLoop = (x: number, z: number) => {
    const n = nearest(x, z);
    // Right of the driving direction: (-tz, tx).
    const right = (x - track.x[n.i]!) * -track.tz[n.i]! + (z - track.z[n.i]!) * track.tx[n.i]!;
    return area > 0 ? right > 0 : right < 0;
  };
  // How high the road is around here: every 40th sample, near ones count most.
  const step = Math.max(1, Math.floor(track.n / 40));
  const roadLevel = (x: number, z: number) => {
    let sum = 0,
      w = 0;
    for (let i = 0; i < track.n; i += step) {
      const q = 1 / (((track.x[i]! - x) ** 2 + (track.z[i]! - z) ** 2) ** 1.5 + 4000);
      sum += track.y[i]! * q;
      w += q;
    }
    return sum / w;
  };
  const lake = kind === 'forest' ? FOREST_LAKE : kind === 'desert' ? DESERT_OASIS : null;
  const river = kind === 'canyon' ? CANYON_RIVER : null;
  const lakeLevel = lake ? roadLevel(lake.x, lake.z) - (kind === 'desert' ? 4 : 7) : 0;
  const terrace = (v: number, n: number) => {
    const t = v * n,
      f = Math.floor(t);
    return (f + smooth(0.28, 0.62, t - f)) / n;
  };
  const natural = (x: number, z: number, d: number): number => {
    if (kind === 'city' || kind === 'neo') return -0.05;
    if (kind === 'coast') {
      const west = smooth(24, -24, x);
      if (insideLoop(x, z)) return mix(-1.5, -7, smooth(30, 110, d)) + 8.5 * smooth(0.6, 0.78, vnoise(x / 74 + 3, z / 74)) * smooth(60, 120, d); // the lagoon and its islets
      const sea = -9 + 34 * smooth(0.56, 0.8, vnoise(x / 170 + 5, z / 170 + 2));
      return mix(mix(1.2, sea, smooth(26, 120, d)), 1.5 + 62 * smooth(30, 330, d) * (0.3 + fbm(x / 120, z / 120)), west);
    }
    const level = roadLevel(x, z);
    if (kind === 'forest') {
      let h = level - 5 + 62 * (fbm(x / 170, z / 170) - 0.36) + 14 * Math.abs(vnoise(x / 46, z / 46) - 0.5) + 46 * smooth(130, 420, d) * fbm(x / 230 + 7, z / 230);
      if (lake) h = mix(lakeLevel - 5, h, smooth(lake.r * 0.72, lake.r * 1.35, Math.hypot(x - lake.x, z - lake.z) + 18 * (vnoise(x / 30, z / 30) - 0.5)));
      return h;
    }
    if (kind === 'canyon') {
      let h = level - 4 + 92 * terrace(smooth(0.34, 0.86, fbm(x / 190 + 11, z / 190 + 4)), 4) * smooth(14, 90, d) + 9 * fbm(x / 34, z / 34);
      const r = lineDistance(CANYON_RIVER, x, z) + 16 * (vnoise(x / 38, z / 38) - 0.5);
      h = mix(RIVER_LEVEL - 4, mix(RIVER_LEVEL + 12, h, smooth(44, 62, r)), smooth(15, 34, r));
      return h;
    }
    // Dunes: long sharp crests, across the evening wind, higher away from the road; table rocks far out.
    const ridge = 1 - Math.abs(2 * vnoise(x / 118 + z / 260, z / 64 - x / 300) - 1);
    let h = level - 3 + 24 * ridge ** 2.2 * smooth(16, 110, d) + 5 * fbm(x / 40, z / 40) + 96 * terrace(smooth(0.6, 0.86, fbm(x / 210 + 31, z / 210)), 3) * smooth(90, 200, d);
    if (lake) h = mix(lakeLevel - 3, h, smooth(lake.r * 0.6, lake.r * 1.5, Math.hypot(x - lake.x, z - lake.z)));
    return h;
  };
  const heightAt = (x: number, z: number): number => {
    if (kind === 'city' || kind === 'neo') return -0.05;
    const n = nearest(x, z);
    const nat = natural(x, z, n.d);
    const y = track.y[n.i]!;
    const edge = track.width[n.i]! / 2 + track.shape.shoulder + 0.8;
    let target = y - 0.45;
    if (track.bridge[n.i]) target = Math.min(nat, y - 9);
    if (track.tunnel[n.i]) target = y + 9;
    const bank = track.tunnel[n.i] ? 14 : kind === 'coast' ? 26 : 40;
    const k = n.d < edge ? 0 : smooth(edge + (kind === 'coast' ? 8 : 0), edge + bank, n.d);
    const h = mix(target, nat, k);
    // Never above the road under the road's own footprint.
    return n.d < edge ? Math.min(h, y - 0.45) : h;
  };
  let minx = Infinity,
    maxx = -Infinity,
    minz = Infinity,
    maxz = -Infinity;
  for (let i = 0; i < track.n; i++) {
    minx = Math.min(minx, track.x[i]!);
    maxx = Math.max(maxx, track.x[i]!);
    minz = Math.min(minz, track.z[i]!);
    maxz = Math.max(maxz, track.z[i]!);
  }
  const water: WaterSpec[] = [];
  if (kind === 'coast') water.push({ kind: 'sea', level: -1.2, minx: minx - 2600, maxx: maxx + 2600, minz: minz - 2600, maxz: maxz + 2600 });
  if (lake) water.push({ kind: 'lake', level: lakeLevel, minx: lake.x - lake.r * 1.5, maxx: lake.x + lake.r * 1.5, minz: lake.z - lake.r * 1.5, maxz: lake.z + lake.r * 1.5 });
  if (river) water.push({ kind: 'river', level: RIVER_LEVEL, minx: 180, maxx: 640, minz: -780, maxz: 860 });
  return { nearest, heightAt, insideLoop, water, lake, river };
}
