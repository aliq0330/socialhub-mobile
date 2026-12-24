import { HZ, TIME } from '../engine/body.ts';
import { BALL_R } from '../engine/field.ts';
import type { View } from '../engine/sim.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface GiantballHud {
  ph: View['ph'];
  /** Seconds of the count, and of the match; `gold` while the next goal wins. */
  t: number; left: number; gold: boolean;
  score: [number, number]; most: number;
  me: number; team: number[]; goals: number[];
  /** 0..8: how much of the wait for the next charge is over. */
  cd: number;
  /** The ball can be shot from here. */
  near: boolean;
  /** 0 on the ground, 1 in the air, 2 on the rope of a house, 3 on the rope of the ball. */
  way: number;
  /** Seconds left of the burning shot. */
  pow: number;
  down: boolean;
}
export function digest(v: View): GiantballHud {
  const o = v.own;
  const d = o ? Math.sqrt((v.ball.x - o.x) ** 2 + (v.ball.y - o.y - 1) ** 2 + (v.ball.z - o.z) ** 2) - BALL_R : 99;
  return {
    ph: v.ph, t: Math.ceil(v.t / HZ), left: Math.ceil(v.left / HZ), gold: v.left <= 0 && (v.gold > 0 || (v.ph !== 'end' && v.ph !== 'over')), score: [v.score[0], v.score[1]], most: v.most, me: v.me, team: v.team, goals: v.goals,
    cd: o ? 8 - Math.ceil((o.cd / TIME.chargeAgain) * 8) : 8, near: d < 9, way: !o || o.g ? (o?.rope === 2 ? 3 : 0) : o.rope === 1 ? 2 : o.rope === 2 ? 3 : 1, pow: o ? Math.ceil(o.pow / HZ) : 0, down: !!o && o.down > 0,
  };
}
export const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
