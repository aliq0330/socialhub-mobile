import { FIELDS } from '../engine/board.ts';

/**
 * Where everything on the board is. Pure numbers. The board lies around the origin, y up; the start is the corner on the right near the player and the
 * way goes clockwise: along the near side to the left, up, and back. One unit is the width of a field.
 */
export const CORNER = 1.6;
export const HALF = 3.5 + CORNER;
export interface Spot { x: number; z: number }

/** Quarter turns of the side a field lies on: 0 near, 1 left, 2 far, 3 right. */
export const sideOf = (i: number): number => Math.floor(i / 8);
export const isCorner = (i: number): boolean => i % 8 === 0;
/** A point of the near side, seen on side `s`. */
export const turned = (p: Spot, s: number): Spot => {
  let { x, z } = p;
  for (let k = 0; k < s; k += 1) [x, z] = [-z, x];
  return { x, z };
};
/** The turn around y that belongs to it. */
export const yawOf = (s: number): number => (-Math.PI / 2) * s;

const mid = HALF - CORNER / 2;
/** Middle of a field, or a point of it: `dx` along the near edge, `dz` outwards. */
export function spotOf(i: number, dx = 0, dz = 0): Spot {
  const k = i % 8;
  return turned({ x: (k === 0 ? mid : 4 - k) + dx, z: mid + dz }, sideOf(i));
}
/** Where the buildings of a field stand. */
export const siteOf = (i: number): Spot => (isCorner(i) ? spotOf(i, -0.12, -0.12) : spotOf(i, 0, -0.4));

/** Places of `count` figures on one field, the first in the middle when it is alone. */
export function standOn(i: number, place: number, count: number): Spot {
  if (isCorner(i)) {
    if (count === 1) return spotOf(i, 0.34, 0.42);
    return spotOf(i, 0.5 - (place % 3) * 0.44, 0.28 + Math.floor(place / 3) * 0.36);
  }
  if (count === 1) return spotOf(i, 0, 0.2);
  if (count === 2) return spotOf(i, place === 0 ? 0.24 : -0.24, 0.2);
  return spotOf(i, 0.3 - (place % 3) * 0.3, 0.1 + Math.floor(place / 3) * 0.34);
}
/** Fields a figure steps on from one to the other. */
export function wayTo(from: number, to: number, back = false): number[] {
  const out: number[] = [];
  let i = from;
  while (i !== to && out.length < FIELDS) {
    i = (i + (back ? FIELDS - 1 : 1)) % FIELDS;
    out.push(i);
  }
  return out;
}
/** The field under a point of the board, or null (the sea, or beside the board). */
export function fieldAt(x: number, z: number): number | null {
  for (let s = 0; s < 4; s += 1) {
    const p = turned({ x, z }, (4 - s) % 4);
    if (p.z < HALF - CORNER || p.z > HALF || p.x > HALF || p.x < -HALF + CORNER) continue;
    if (p.x > HALF - CORNER) return s * 8;
    return s * 8 + Math.min(7, Math.max(1, Math.round(4 - p.x)));
  }
  return null;
}

/** The map in the sea: where a city or sight is on it (longitude and latitude as in `tools/games/estate/turkey.py`). */
export const MAP_AT: Spot = { x: 0, z: -0.75 };
const K = 0.352;
const geo = (lon: number, lat: number): Spot => ({ x: MAP_AT.x + (lon - 35.3) * K * Math.cos((39 * Math.PI) / 180), z: MAP_AT.z - (lat - 39.05) * K });
export const ON_MAP: Readonly<Record<string, Spot>> = {
  mardin: geo(40.74, 37.31), urfa: geo(38.79, 37.16), nemrut: geo(38.74, 37.98), antep: geo(37.38, 37.06), kars: geo(43.1, 40.6), van: geo(43.9, 38.5), erzurum: geo(41.27, 39.9), rize: geo(40.52, 41.02), trabzon: geo(39.72, 41.0),
  kapadokya: geo(34.8, 38.65), samsun: geo(36.33, 41.29), konya: geo(32.49, 37.87), kayseri: geo(35.6, 38.85), ankara: geo(32.86, 39.93), pamukkale: geo(29.4, 38.0), mersin: geo(34.4, 36.85), adana: geo(35.4, 37.15), antalya: geo(30.71, 37.0),
  denizli: geo(29.0, 37.65), mugla: geo(28.36, 37.2), efes: geo(27.45, 37.95), izmir: geo(27.14, 38.45), bursa: geo(29.06, 40.18), istanbul: geo(28.8, 41.1),
};
export const TRAY: Spot = { x: 0, z: 2.35 };
