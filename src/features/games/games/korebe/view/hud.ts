import { REACH, TIME, WHO, type View } from '../engine/sim.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface KorebeHud {
  ph: View['ph'];
  ebe: number;
  /** Seconds left in the match and in the phase. */
  left: number;
  t: number;
  score: number[];
  who: number[];
  own: { breath: number; puff: boolean; dash: number; main: number; listen: number; listening: boolean; safe: boolean; close: boolean } | null;
  grab: { seat: number; options: number[]; pick: number; right: boolean; girl: boolean | null; tall: boolean | null; not: number } | null;
}
/** How much of a waiting time is over, in eighths. */
const back = (left: number, whole: number): number => Math.round((1 - Math.min(1, left / whole)) * 8) / 8;

export function digest(v: View): KorebeHud {
  const o = v.own;
  const e = v.men[v.ebe];
  const blind = v.me === v.ebe;
  return {
    ph: v.ph, ebe: v.ebe, left: Math.max(0, Math.ceil(v.left / 30)), t: Math.ceil(v.t / 30), score: v.score, who: v.who,
    own: o ? {
      breath: Math.round(o.st * 16) / 16, puff: o.puff === 1, dash: back(o.cd, TIME.dashAgain), main: back(o.cm, blind ? TIME.lungeAgain : TIME.clapAgain), listen: back(o.cl, TIME.listenAgain), listening: o.lis > 0, safe: o.safe > 0,
      close: !blind && !!e && o.ct === 0 && o.safe === 0 && Math.hypot(e.x - o.x, e.z - o.z) < REACH.touch,
    } : null,
    grab: v.grab ? { seat: v.grab.seat, options: v.grab.options, pick: v.grab.pick, right: v.grab.right, girl: v.grab.girl, tall: v.grab.tall, not: v.grab.not } : null,
  };
}

/** Names the clues have already ruled out. */
export function ruledOut(seat: number, g: NonNullable<KorebeHud['grab']>, who: readonly number[]): boolean {
  const bits = who[seat] ?? 0;
  return g.not === seat || (g.girl !== null && g.girl !== ((bits & WHO.girl) !== 0)) || (g.tall !== null && g.tall !== ((bits & WHO.tall) !== 0));
}

/** Seats from most points to fewest. */
export const ranking = (score: readonly number[]): number[] => score.map((_, i) => i).sort((a, b) => score[b]! - score[a]! || a - b);
