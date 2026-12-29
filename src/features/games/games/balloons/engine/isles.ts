import { clamp, cos, length, sin } from '../../../kit/physics/num.ts';

import { ARENAS, type Arena, type Isle, type MapId, type ModeId, type Swing } from './maps.ts';

/**
 * The ground of an arena (`maps.ts`): where one can stand at this moment. Everything here follows from the clock of the round alone, so the arena server,
 * every phone and the Blender scenes agree without a message.
 */
export const HZ = 30;
export const T = (seconds: number): number => Math.round(seconds * HZ);

/** Which arena, which way to play, and how many steps a round has: together with the clock this says where everything is. */
export interface Field { map: MapId; mode: ModeId; long: number }
export const arenaOf = (f: Pick<Field, 'map'>): Arena => ARENAS[f.map];

/** The cloud below: here somebody begins to fall, and here they are gone. */
export const FALL = -5.5;
export const GONE = -16;
export const WARN = T(4);

const NEVER = 1e9;
/* ------------------------------------------------ Hayatta Kalma: the ring that closes */
const RING = { from: 37, to: 5, least: 3.4, begin: T(5) } as const;
/** How far from the middle one is safe; further out the storm bursts balloons. */
export function ringAt(f: Field, c: number): number {
  if (f.mode !== 'survival') return NEVER;
  if (c > f.long) return Math.max(RING.least, RING.to - ((c - f.long) / T(12)) * (RING.to - RING.least));
  return RING.from + (RING.to - RING.from) * clamp((c - RING.begin) / (f.long - RING.begin), 0, 1);
}
/** The step of the round at which this isle breaks away. */
export function breaks(f: Field, i: number): number {
  const q = ARENAS[f.map].isles[i]!;
  if (q.falls === undefined) return NEVER;
  if (f.mode === 'team') return f.long - T(q.falls) + T(0.5);
  if (f.mode !== 'survival') return NEVER;
  const far = q.orbit ? q.orbit.far : length(q.x, q.z);
  return Math.round(RING.begin + ((RING.from - far) / (RING.from - RING.to)) * (f.long - RING.begin));
}
/** How far it has sunk by now. */
const sunk = (c: number, at: number): number => { const t = (c - at) / HZ; return t <= 0 ? 0 : 2.6 * t * t; };
const swing = (s: Swing | undefined, t: number): number => (s ? s[0] * sin(t * s[1] + (s[2] ?? 0)) : 0);

/** Where an isle is: x, y (its top), z; `gone` once it is in the clouds. */
export interface Place { x: number; y: number; z: number; gone: boolean }
export function isleAt(f: Field, i: number, c: number): Place {
  const q = ARENAS[f.map].isles[i]!;
  const t = c / HZ;
  let [x, y, z] = [q.x, q.y, q.z];
  if (q.sway) { x += swing(q.sway.x, t); y += swing(q.sway.y, t); z += swing(q.sway.z, t); }
  if (q.orbit) { const a = q.orbit.from + t * q.orbit.rate; x = cos(a) * q.orbit.far; z = sin(a) * q.orbit.far; }
  const down = sunk(c, breaks(f, i));
  if (down > 0) y -= down;
  return { x, y, z, gone: down > 22 };
}
/** All of them; the last answer is kept, one step asks many times. */
let last: { c: number; long: number; map: MapId | ''; mode: ModeId | ''; at: Place[] } = { c: -1, long: 0, map: '', mode: '', at: [] };
export function isles(f: Field, c: number): readonly Place[] {
  if (last.c !== c || last.long !== f.long || last.map !== f.map || last.mode !== f.mode) last = { c, long: f.long, map: f.map, mode: f.mode, at: ARENAS[f.map].isles.map((_, i) => isleAt(f, i, c)) };
  return last.at;
}
/** Width of the rock `down` metres under its top. */
export const rock = (q: Pick<Isle, 'r' | 'deep'>, down: number): number => { const k = clamp(1 - down / q.deep, 0, 1); return q.r * (0.25 * k + 0.75 * Math.sqrt(k)); };
/** The same for a hull: share of the deck's width. */
export const hull = (q: Pick<Isle, 'deep'>, down: number): number => { const k = clamp(down / q.deep, 0, 1); return k >= 1 ? 0 : 1 - 0.42 * k * k; };
/** Too thin to be a wall: planks, lifts, turning plates. */
export const wall = (q: Isle): boolean => q.deep > 1;
/** Is this place over (or on) the isle, `more` metres beyond its edge at the most? */
export function above(q: Isle, p: Place, x: number, z: number, more = 0): boolean {
  if (q.hx) return Math.abs(x - p.x) <= q.hx + more && Math.abs(z - p.z) <= q.hz! + more;
  return length(x - p.x, z - p.z) <= q.r + more;
}
/** From the middle of an isle to its edge, in the direction (ux, uz). */
export const reach = (q: Isle, ux: number, uz: number): number => (q.hx ? Math.min(Math.abs(ux) > 1e-6 ? q.hx / Math.abs(ux) : 1e9, Math.abs(uz) > 1e-6 ? q.hz! / Math.abs(uz) : 1e9) : q.r);
/** The isle under a place, the highest one; -1 = only clouds. */
export function under(f: Field, at: readonly Place[], x: number, y: number, z: number, more = 0): number {
  const list = ARENAS[f.map].isles;
  let best = -1;
  for (let i = 0; i < at.length; i += 1) if (!at[i]!.gone && at[i]!.y <= y + 0.6 && above(list[i]!, at[i]!, x, z, more) && (best < 0 || at[i]!.y > at[best]!.y)) best = i;
  return best;
}
/** Inside the body of an isle (its walls `more` metres thicker)? */
export function solid(q: Isle, p: Place, x: number, y: number, z: number, more = 0): boolean {
  if (p.gone || y > p.y + more * 0.8 || y < p.y - q.deep - more) return false;
  const down = Math.max(0, p.y - y);
  if (q.hx) { const k = hull(q, Math.min(down, q.deep * 0.99)); return Math.abs(x - p.x) < q.hx * (0.5 + 0.5 * k) + more && Math.abs(z - p.z) < q.hz! * k + more; }
  return length(x - p.x, z - p.z) < (wall(q) ? rock(q, down) : q.r) + more;
}
/** A ray from the sky's point of view: is there rock between two places? */
export function hidden(f: Field, at: readonly Place[], ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  for (let n = 1; n < 12; n += 1) { const t = n / 12; if (inRock(f, at, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return true; }
  return false;
}
/** Is this place inside an isle or a stone? */
export function inRock(f: Field, at: readonly Place[], x: number, y: number, z: number): boolean {
  const a = ARENAS[f.map];
  for (let i = 0; i < at.length; i += 1) if (solid(a.isles[i]!, at[i]!, x, y, z)) return true;
  for (const s of a.stones) { const p = at[s.on]!; if (!p.gone && y >= p.y && y < p.y + s.h && length(x - p.x - s.x, z - p.z - s.z) < s.r) return true; }
  return false;
}
/** Which isles one gets to from which, on foot and by flying. */
export const WAYS: Readonly<Record<MapId, readonly (readonly number[])[]>> = {
  isles: [[5, 6, 7, 8, 9, 10, 3, 4], [5, 7, 9], [6, 8, 10], [0, 11, 5, 8], [0, 12, 6, 7], [1, 0, 11, 3], [2, 0, 12, 4], [1, 0, 4], [2, 0, 3], [1, 0], [2, 0], [5, 3], [6, 4]],
  candy: [[5, 6, 7, 8, 9, 10, 3, 4], [5, 7, 9], [6, 8, 10], [0, 11, 5, 8], [0, 12, 6, 7], [1, 0, 11, 3], [2, 0, 12, 4], [1, 0, 4], [2, 0, 3], [1, 0], [2, 0], [5, 3], [6, 4]],
  pirate: [[5, 6, 7, 8, 9, 10, 11, 12, 3, 4], [5, 7, 9], [6, 8, 10], [0, 5, 8, 12], [0, 6, 7, 11], [1, 0, 3], [2, 0, 4], [1, 0, 4], [2, 0, 3], [1, 0], [2, 0], [0, 4], [0, 3]],
  space: [[5, 6, 7, 8, 1, 2], [5, 6, 7, 8, 0, 9], [5, 6, 7, 8, 0, 10], [5, 6, 7, 8, 9], [5, 6, 7, 8, 10], [0, 1, 2, 3, 4, 9, 10], [0, 1, 2, 3, 4, 9, 10], [0, 1, 2, 3, 4, 9, 10], [0, 1, 2, 3, 4, 9, 10], [1, 3, 5, 6, 7, 8], [2, 4, 5, 6, 7, 8]],
};

/* ---------------------------------------------------------------- the wind */
const EVERY = 15;
const LONG = 5.5;
/** Seconds before a gust in which streamers and the display say where it will come from. */
const SOON = 2;
export interface Wind { x: number; z: number; /** 0..1 */ power: number; /** 0..1: it is about to blow. */ soon: number }
/** The gust of this moment: every 15 s from another side. Once the round's time is over in a storm it never stops. */
export function windAt(f: Field, c: number, seed: number, given: number): Wind {
  const strength = given * ARENAS[f.map].wind;
  const t = c / HZ;
  const n = Math.floor(t / EVERY);
  const in_ = t - n * EVERY - (EVERY - LONG);
  const a = ((seed % 997) * 0.37 + n * 2.4) % 6.283185307179586;
  const storm = c > f.long && (f.mode === 'team' || f.mode === 'survival') ? clamp((c - f.long) / HZ / 4, 0, 1) : 0;
  const gust = in_ <= 0 ? 0 : clamp(in_ / 0.8, 0, 1) * clamp((LONG - in_) / 0.8, 0, 1);
  return { x: sin(a), z: cos(a), power: strength * Math.max(gust, storm * (0.8 + 0.3 * sin(t * 1.3))), soon: strength > 0 && in_ > -SOON && in_ <= 0 ? 1 + in_ / SOON : 0 };
}

/* ---------------------------------------------------------------- what the arenas do themselves */
/** Direction of the first arm of the turning lollipop. */
export const sweepAt = (f: Field, c: number): number => { const s = ARENAS[f.map].sweeper; return s ? ((c / HZ) * s.rate) % 6.283185307179586 : 0; };
/** The core of the station: 0..1 while it loads, 1 in the very step in which it goes off. */
export const PULSE = { warn: T(2.4), far: 9.4, high: 4 } as const;
export function pulseAt(f: Field, c: number): number {
  const every = ARENAS[f.map].pulse;
  if (!every) return 0;
  const left = (T(every) - (c % T(every))) % T(every);
  return c < T(every) - PULSE.warn ? 0 : left > PULSE.warn ? 0 : 1 - left / PULSE.warn;
}
/** Two cannon balls at a time, one the mirror of the other, so that it is the same for both teams. `left`: steps until they come down. */
export const CANNON = { warn: T(2.6) } as const;
export function cannonAt(f: Field, c: number, seed: number): { left: number; n: number; at: [Place, Place] } | null {
  const every = ARENAS[f.map].cannons;
  if (!every) return null;
  const n = Math.floor((c + CANNON.warn) / T(every));
  const left = n * T(every) - c;
  if (n < 1 || left < 0 || left > CANNON.warn) return null;
  // the great ship more often than the rest; where it will be, not where it is
  const pick = (seed * 7 + n * 5) % 8;
  const on = [0, 5, 0, 1, 0, 7, 0, 3][pick]!;
  const q = ARENAS[f.map].isles[on]!;
  const o = isleAt(f, on, n * T(every));
  const [a, b] = [sin(seed * 0.61 + n * 2.3), sin(seed * 1.17 + n * 4.1)];
  const [x, z] = q.hx ? [a * (q.hx - 1.5), b * (q.hz! - 1)] : [a * q.r * 0.6, b * q.r * 0.6];
  return { left, n, at: [{ x: o.x + x, y: o.y, z: o.z + z, gone: o.gone }, { x: -(o.x + x), y: o.y, z: -(o.z + z), gone: o.gone }] };
}
