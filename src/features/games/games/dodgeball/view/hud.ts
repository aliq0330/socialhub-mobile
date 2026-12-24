import { TIME, standing, type View } from '../engine/sim.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface DodgeballHud {
  ph: View['ph'];
  round: number;
  wins: [number, number];
  need: number;
  last: number;
  /** Seconds left in the round, 0 = extra time; the count before it (3, 2, 1), 0 = none. */
  left: number;
  count: number;
  team: number[];
  /** Who still stands. */
  up: boolean[];
  score: number[];
  own: { team: number; out: boolean; ball: boolean; /** The ball must be carried back first. */ cold: boolean; charging: boolean; charge: number; guard: number; slide: number; calling: boolean; /** Seconds until the ball is taken away; 0 = plenty. */ hurry: number } | null;
}
const eighth = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 8) / 8;

export function digest(v: View): DodgeballHud {
  const o = v.own;
  const b = o && o.h >= 0 ? v.balls[o.h] : undefined;
  const left = o ? TIME.hold - o.ho : 0;
  return {
    ph: v.ph, round: v.round, wins: v.wins, need: v.need, last: v.last, left: Math.max(0, Math.ceil(v.left / 30)), count: v.ph === 'count' && v.t <= TIME.count ? Math.ceil(v.t / (TIME.count / 3)) : 0,
    team: v.team, up: v.men.map(standing), score: v.score,
    own: o ? {
      team: o.team, out: !standing(o), ball: o.h >= 0, cold: b?.c === 1, charging: o.ch > 0, charge: eighth(o.ch / TIME.charge), guard: eighth(1 - o.cb / (v.window + TIME.braceAgain)), slide: eighth(1 - o.cs / TIME.slideAgain), calling: o.call > 0,
      hurry: o.h >= 0 && v.ph === 'play' && left <= 90 ? Math.max(1, Math.ceil(left / 30)) : 0,
    } : null,
  };
}

/** Seats from most points to fewest. */
export const ranking = (score: readonly number[]): number[] => score.map((_, i) => i).sort((a, b) => score[b]! - score[a]! || a - b);
