import { clamp, cos, length, sin } from '../../../kit/physics/num.ts';

/**
 * Sky Isles (Gökyüzü Adaları): where one can stand, and how it moves. Everything here follows from the clock of the round alone, so the arena server,
 * every phone and the Blender scene (`tools/games/balloons/isles.py` reads this file) agree without a message. The map looks the same after a half turn.
 * Metres; y up. Team 0 begins at -z.
 */
export const HZ = 30;
export const T = (seconds: number): number => Math.round(seconds * HZ);

export interface Isle {
  kind: 'home' | 'heart' | 'side' | 'step' | 'bridge' | 'lift';
  x: number; z: number; y: number;
  /** Radius of a round one; half sizes of a bridge. */
  r: number; hx?: number; hz?: number;
  /** How far the rock reaches down. */
  deep: number;
}
export const ISLES: readonly Isle[] = [
  { kind: 'heart', x: 0, z: 0, y: 0, r: 9.5, deep: 9 },
  { kind: 'home', x: 0, z: -28, y: 1.2, r: 7.5, deep: 7.5 },
  { kind: 'home', x: 0, z: 28, y: 1.2, r: 7.5, deep: 7.5 },
  { kind: 'side', x: 19, z: 0, y: 2.2, r: 5.2, deep: 6.5 },
  { kind: 'side', x: -19, z: 0, y: 2.2, r: 5.2, deep: 6.5 },
  { kind: 'step', x: 11, z: -15.5, y: 0.6, r: 4.4, deep: 5.5 },
  { kind: 'step', x: -11, z: 15.5, y: 0.6, r: 4.4, deep: 5.5 },
  { kind: 'step', x: -11, z: -15.5, y: 2, r: 4.4, deep: 5.5 },
  { kind: 'step', x: 11, z: 15.5, y: 2, r: 4.4, deep: 5.5 },
  { kind: 'bridge', x: 0, z: -15, y: 0.5, r: 3.2, hx: 1.5, hz: 3, deep: 0.4 },
  { kind: 'bridge', x: 0, z: 15, y: 0.5, r: 3.2, hx: 1.5, hz: 3, deep: 0.4 },
  { kind: 'lift', x: 17.5, z: -9.6, y: 1.8, r: 1.9, deep: 0.5 },
  { kind: 'lift', x: -17.5, z: 9.6, y: 1.8, r: 1.9, deep: 0.5 },
];
/** Things to hide behind and to jump on: isle, place on it, radius, height. */
export const STONES: readonly { on: number; x: number; z: number; r: number; h: number }[] = [
  { on: 0, x: 0, z: 0, r: 1.7, h: 1.15 },
  { on: 0, x: 5.6, z: 3.2, r: 0.95, h: 1.4 }, { on: 0, x: -5.6, z: -3.2, r: 0.95, h: 1.4 },
  { on: 0, x: -5, z: 4.6, r: 0.75, h: 1 }, { on: 0, x: 5, z: -4.6, r: 0.75, h: 1 },
  { on: 1, x: 3.4, z: 1.8, r: 0.9, h: 1.3 }, { on: 2, x: -3.4, z: -1.8, r: 0.9, h: 1.3 },
  { on: 1, x: -3.8, z: 1.4, r: 0.7, h: 0.95 }, { on: 2, x: 3.8, z: -1.4, r: 0.7, h: 0.95 },
  { on: 3, x: 1.6, z: 1.6, r: 0.85, h: 1.2 }, { on: 4, x: -1.6, z: -1.6, r: 0.85, h: 1.2 },
  // trees: only the trunk is in the way
  { on: 0, x: 3.6, z: 7.6, r: 0.3, h: 5 }, { on: 0, x: -3.6, z: -7.6, r: 0.3, h: 5 },
  { on: 1, x: -5, z: -3.4, r: 0.3, h: 5 }, { on: 2, x: 5, z: 3.4, r: 0.3, h: 5 }, { on: 1, x: 5, z: -3.4, r: 0.3, h: 5 }, { on: 2, x: -5, z: 3.4, r: 0.3, h: 5 },
  { on: 3, x: 2.9, z: -2.4, r: 0.3, h: 5 }, { on: 4, x: -2.9, z: 2.4, r: 0.3, h: 5 },
];
/** Columns of rising air between the isles: they carry everybody up, balloons or not. */
export const DRAFTS: readonly { x: number; z: number; r: number; top: number }[] = [
  { x: -17.5, z: -9.6, r: 2.3, top: 8.5 }, { x: 17.5, z: 9.6, r: 2.3, top: 8.5 },
];
/** Where a gift balloon can come down: isle and place on it. */
export const GIFTS: readonly { on: number; x: number; z: number }[] = [
  { on: 0, x: 0, z: 6.4 }, { on: 3, x: 0, z: -2 }, { on: 4, x: 0, z: 2 }, { on: 0, x: 0, z: -6.4 }, { on: 7, x: 0, z: 0 }, { on: 8, x: 0, z: 0 }, { on: 0, x: 6.8, z: 0 }, { on: 0, x: -6.8, z: 0 },
];
/** Which isles one gets to from which, on foot and by jumping. */
export const WAYS: readonly (readonly number[])[] = [
  [5, 6, 7, 8, 9, 10, 3, 4], [5, 7, 9], [6, 8, 10], [0, 11, 5, 8], [0, 12, 6, 7], [1, 0, 11, 3], [2, 0, 12, 4], [1, 0, 4], [2, 0, 3], [1, 0], [2, 0], [5, 3], [6, 4],
];
/** The cloud below: here somebody begins to fall, and here they are gone. */
export const FALL = -5.5;
export const GONE = -16;

/** Steps before the end of a round at which each kind breaks away; the heart stays. */
const BREAKS: Readonly<Record<Isle['kind'], number>> = { heart: -1e9, home: 0, side: T(14), step: T(30), bridge: T(22), lift: T(30) };
export const WARN = T(4);
/** The step of the round at which this isle breaks away. */
export const breaks = (i: number, long: number): number => (ISLES[i]!.kind === 'heart' ? 1e9 : long - BREAKS[ISLES[i]!.kind] + T(0.5));
/** How far it has sunk by now. */
const sunk = (c: number, at: number): number => { const t = (c - at) / HZ; return t <= 0 ? 0 : 2.6 * t * t; };

/** Where an isle is: x, y (its top), z; `gone` once it is in the clouds. */
export interface Place { x: number; y: number; z: number; gone: boolean }
export function isleAt(i: number, c: number, long: number): Place {
  const q = ISLES[i]!;
  const t = c / HZ;
  let [x, y, z] = [q.x, q.y, q.z];
  if (q.kind === 'bridge') { z += (q.z > 0 ? 1 : -1) * sin(t * 0.55) * 2.6; y += sin(t * 0.9) * 0.12; }
  else if (q.kind === 'lift') y += sin(t * 0.5) * 2.9;
  const down = sunk(c, breaks(i, long));
  if (down > 0) y -= down;
  return { x, y, z, gone: down > 22 };
}
/** All of them; the last answer is kept, one step asks many times. */
let last: { c: number; long: number; at: Place[] } = { c: -1, long: 0, at: [] };
export function isles(c: number, long: number): readonly Place[] {
  if (last.c !== c || last.long !== long) last = { c, long, at: ISLES.map((_, i) => isleAt(i, c, long)) };
  return last.at;
}
/** Width of the rock `down` metres under its top. */
export const rock = (q: Isle, down: number): number => { const k = clamp(1 - down / q.deep, 0, 1); return q.r * (0.25 * k + 0.75 * Math.sqrt(k)); };
/** Is this place over (or on) the isle, `more` metres beyond its edge at the most? */
export function above(i: number, p: Place, x: number, z: number, more = 0): boolean {
  const q = ISLES[i]!;
  if (q.hx) return Math.abs(x - p.x) <= q.hx + more && Math.abs(z - p.z) <= q.hz! + more;
  return length(x - p.x, z - p.z) <= q.r + more;
}
/** The isle under a place, the highest one; -1 = only clouds. */
export function under(at: readonly Place[], x: number, y: number, z: number, more = 0): number {
  let best = -1;
  for (let i = 0; i < at.length; i += 1) if (!at[i]!.gone && at[i]!.y <= y + 0.6 && above(i, at[i]!, x, z, more) && (best < 0 || at[i]!.y > at[best]!.y)) best = i;
  return best;
}
/** A ray from the sky's point of view: is there rock between two places? */
export function hidden(at: readonly Place[], ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  for (let n = 1; n < 12; n += 1) { const t = n / 12; if (inRock(at, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return true; }
  return false;
}
/** Is this place inside an isle or a stone? */
export function inRock(at: readonly Place[], x: number, y: number, z: number): boolean {
  for (let i = 0; i < at.length; i += 1) {
    const [q, p] = [ISLES[i]!, at[i]!];
    if (p.gone || y > p.y || y < p.y - q.deep) continue;
    if (q.hx ? above(i, p, x, z) : length(x - p.x, z - p.z) < rock(q, p.y - y)) return true;
  }
  for (const s of STONES) { const p = at[s.on]!; if (!p.gone && y >= p.y && y < p.y + s.h && length(x - p.x - s.x, z - p.z - s.z) < s.r) return true; }
  return false;
}

/* ---------------------------------------------------------------- the wind */
const EVERY = 15;
const LONG = 5.5;
/** Seconds before a gust in which streamers and the display say where it will come from. */
const SOON = 2;
export interface Wind { x: number; z: number; /** 0..1 */ power: number; /** 0..1: it is about to blow. */ soon: number }
/** The gust of this moment: every 15 s from another side. After the end of the round it never stops. */
export function windAt(c: number, long: number, seed: number, strength: number): Wind {
  const t = c / HZ;
  const n = Math.floor(t / EVERY);
  const in_ = t - n * EVERY - (EVERY - LONG);
  const a = ((seed % 997) * 0.37 + n * 2.4) % 6.283185307179586;
  const storm = c > long ? clamp((c - long) / HZ / 4, 0, 1) : 0;
  const gust = in_ <= 0 ? 0 : clamp(in_ / 0.8, 0, 1) * clamp((LONG - in_) / 0.8, 0, 1);
  return { x: sin(a), z: cos(a), power: strength * Math.max(gust, storm * (0.8 + 0.3 * sin(t * 1.3))), soon: strength > 0 && in_ > -SOON && in_ <= 0 ? 1 + in_ / SOON : 0 };
}
