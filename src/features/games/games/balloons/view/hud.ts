import { TIME } from '../engine/body.ts';
import { HZ, windAt } from '../engine/isles.ts';
import { FLAG, helpFor, type View } from '../engine/sim.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface BalloonsHud {
  ph: View['ph'];
  /** Seconds of the count, and of the round; `storm` once its time is over. */
  t: number; left: number; storm: boolean;
  round: number; wins: [number, number]; need: number; last: number;
  me: number; team: number[];
  /** Balloons by seat; -1 = out. */
  men: number[];
  /** Mine: balloons, flaps left, darts. */
  n: number; air: number; ammo: number;
  /** 0..8: how much of the wait is over. */
  push: number; bomb: number; super: number;
  /** I fall; a friend holds me; I hold a friend; a friend near me falls; I am out. */
  fall: boolean; held: boolean; holds: boolean; help: boolean; out: boolean; ground: boolean;
  /** -1 = calm, 0 = a gust is coming, 1 = it blows. */
  gust: number;
}
const eighth = (left: number, of: number): number => 8 - Math.ceil((left / of) * 8);
export function digest(v: View): BalloonsHud {
  const o = v.own;
  const men = v.men.map((m, i) => ({ x: m[0], y: m[1], z: m[2], team: v.team[i]! as 0 | 1, out: m[7] & FLAG.out ? 1 : 0, fall: m[7] & FLAG.fall ? 1 : m[7] & FLAG.rope ? 2 : 0, g: m[7] & FLAG.ground ? 1 : 0, n: m[8], spent: 0 }) as const);
  const w = windAt(v.c, v.long, v.seed, v.wind);
  return {
    ph: v.ph, t: Math.ceil(v.t / HZ), left: Math.max(0, Math.ceil((v.long - v.c) / HZ)), storm: v.ph === 'play' && v.c >= v.long, round: v.round, wins: [v.wins[0], v.wins[1]], need: v.need, last: v.last, me: v.me, team: v.team,
    men: v.men.map((m) => (m[7] & FLAG.out ? -1 : m[8])), n: o?.n ?? 0, air: o?.air ?? 0, ammo: o?.am ?? 0,
    push: o ? eighth(o.pc, TIME.push) : 8, bomb: o ? eighth(o.bc, TIME.bomb) : 8, super: o ? eighth(o.sc, TIME.super) : 8,
    fall: o?.fall === 1, held: o?.fall === 2, holds: !!o && o.sv >= 0, help: !!o && v.ph === 'play' && !o.out && helpFor(men, v.me) >= 0, out: o?.out === 1, ground: o?.g === 1, gust: v.ph !== 'play' ? -1 : w.power > 0.15 ? 1 : w.soon > 0 ? 0 : -1,
  };
}
export const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
