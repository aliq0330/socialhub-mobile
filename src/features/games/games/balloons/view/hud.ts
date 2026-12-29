import { TIME } from '../engine/body.ts';
import { HZ, ringAt, windAt } from '../engine/isles.ts';
import type { MapId, ModeId } from '../engine/maps.ts';
import { KING, STEAL, gateZ } from '../engine/modes.ts';
import { FLAG, helpFor, type View } from '../engine/sim.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface BalloonsHud {
  ph: View['ph']; map: MapId; mode: ModeId;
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
  /** What is played for: how far each team is and how far one has to come; who holds it now (0, 1, 2 = both, -1). Dev Balon: `at` -20..20, where it hangs between the gates. */
  goal: { a: number; b: number; need: number; hold: number; at: number } | null;
  /** Seconds until I am back; I carry a stolen balloon; my team's nest was robbed; I hang on a rope; I am outside the ring. */
  back: number; load: boolean; ride: boolean; outside: boolean;
  /** -1 = calm, 0 = a gust is coming, 1 = it blows. */
  gust: number;
}
const eighth = (left: number, of: number): number => 8 - Math.ceil((left / of) * 8);
export function digest(v: View): BalloonsHud {
  const o = v.own;
  const men = v.men.map((m, i) => ({ x: m[0], y: m[1], z: m[2], team: v.team[i]! as 0 | 1, out: m[7] & FLAG.out ? 1 : 0, fall: m[7] & FLAG.fall ? 1 : m[7] & FLAG.rope ? 2 : 0, g: m[7] & FLAG.ground ? 1 : 0, n: m[8], spent: 0 }) as const);
  const field = { map: v.map, mode: v.mode, long: v.long };
  const w = windAt(field, v.c, v.seed, v.wind);
  const { king, hold, got, big } = v.aim;
  const goal = v.mode === 'king' ? { a: Math.floor(king[0] * 2) / 2, b: Math.floor(king[1] * 2) / 2, need: KING.need, hold, at: 0 } : v.mode === 'steal' ? { a: got[0], b: got[1], need: STEAL.need, hold: -1, at: 0 } : v.mode === 'giant' && big ? { a: 0, b: 0, need: 0, hold: Math.abs(big[2]) < 0.6 ? -1 : big[2] > 0 ? 0 : 1, at: Math.max(-20, Math.min(20, Math.round((big[2] / gateZ(v.map)) * 20))) } : null;
  return {
    ph: v.ph, map: v.map, mode: v.mode, goal, back: v.back > 0 ? Math.ceil(v.back / HZ) : 0, load: !!o && !o.out && o.ld > 0, ride: !!o && o.ln >= 0, outside: !!o && !o.out && v.ph === 'play' && Math.hypot(o.x, o.z) > ringAt(field, v.c) - 1.5, t: Math.ceil(v.t / HZ), left: Math.max(0, Math.ceil((v.long - v.c) / HZ)), storm: v.ph === 'play' && v.c >= v.long, round: v.round, wins: [v.wins[0], v.wins[1]], need: v.need, last: v.last, me: v.me, team: v.team,
    men: v.men.map((m) => (m[7] & FLAG.out ? -1 : m[8])), n: o?.n ?? 0, air: o?.air ?? 0, ammo: o?.am ?? 0,
    push: o ? eighth(o.pc, TIME.push) : 8, bomb: o ? eighth(o.bc, TIME.bomb) : 8, super: o ? eighth(o.sc, TIME.super) : 8,
    fall: o?.fall === 1, held: o?.fall === 2, holds: !!o && o.sv >= 0, help: !!o && v.ph === 'play' && !o.out && helpFor(men, v.me) >= 0, out: o?.out === 1, ground: o?.g === 1, gust: v.ph !== 'play' ? -1 : w.power > 0.15 ? 1 : w.soon > 0 ? 0 : -1,
  };
}
export const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
