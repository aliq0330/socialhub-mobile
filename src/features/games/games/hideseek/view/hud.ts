import { worldAt } from '../engine/places.ts';
import { copyable, reachable, HZ, TIME, TRICKS, type View } from '../engine/sim.ts';

/** The colours of the two sides: who hides, who seeks. */
export const SIDE_COLORS = ['#2FE0A2', '#FF8A3C'] as const;

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when something here changes. */
export interface HideHud {
  ph: View['ph']; half: number; halves: number;
  /** Seconds left of the phase. */
  left: number;
  side: (0 | 1)[]; dead: (0 | 1)[]; girl: (0 | 1)[];
  alive: number;
  /** The room a counting seeker looks at; seconds until somebody who is out may make a noise again. */
  tour: string | null; prank: number;
  won: View['won'];
  own: {
    side: 0 | 1; form: number;
    /** Whole seconds until each button works again (0 = now), and how much of the wait is over, in twelfths. */
    main: number; strike: number; radar: number; radarFill: number;
    /** There is something to copy, to touch, somebody to strike. */
    can: boolean; strikes: boolean;
    stun: boolean; flee: boolean; look: boolean;
    /** The trick: which, seconds until it works again, how much of the wait is over, whether it would do something now; standing stiff. */
    trick: number; trickWait: number; trickFill: number; trickOn: boolean; stiff: boolean;
  } | null;
  red: number;
}
const secs = (steps: number): number => Math.ceil(steps / HZ);

/** The people my hand could reach, as far as this phone knows. */
export const seenPeople = (v: View): (readonly [number, number, number])[] => v.men.flatMap((m, i) => (m && i !== v.me && v.side[i] !== v.side[v.me] && m.form < 0 ? [[i, m.x, m.z] as const] : []));

export function digest(v: View): HideHud {
  const o = v.own;
  return {
    ph: v.ph, half: v.half, halves: v.halves, left: Math.max(0, secs(v.t)), side: v.side, dead: v.dead, girl: v.girl, won: v.won,
    tour: worldAt(v.at).rooms[v.tour]?.id ?? null, prank: secs(v.prank ?? 0),
    alive: v.side.filter((s, i) => s === 0 && !v.dead[i]).length,
    own: o ? {
      side: o.side, form: o.form, main: secs(o.cm), strike: secs(o.cs), radar: secs(o.cr), radarFill: Math.round((1 - Math.min(1, o.cr / TIME.radar)) * 12) / 12,
      can: o.side === 0 ? copyable(o, v.things) !== null : reachable(o, v.things, seenPeople(v)) !== null,
      strikes: o.side === 0 && v.men.some((m, i) => m !== null && v.side[i] === 1 && Math.hypot(m.x - o.x, m.z - o.z) < 2.6),
      stun: o.stun > 0, flee: o.flee > 0 && o.form < 0, look: o.look > 0,
      trick: o.tr, trickWait: secs(o.ct), trickFill: Math.round((1 - Math.min(1, o.ct / TIME[TRICKS[o.side === 0 ? 'hide' : 'seek'][o.tr]])) * 12) / 12,
      trickOn: o.ct === 0 && o.stun === 0 && o.stiff === 0 && (o.side === 1 ? v.ph === 'seek' : o.tr === 2 ? v.ph === 'seek' : o.form >= 0), stiff: o.stiff > 0,
    } : null,
    red: v.red.length,
  };
}

/** Seats from most points to fewest. */
export const ranking = (score: readonly number[]): number[] => score.map((_, i) => i).sort((a, b) => score[b]! - score[a]! || a - b);

/** Whom somebody without a body of their own watches: `turn` counts the presses on "next". */
export function watched(v: Pick<View, 'side' | 'dead' | 'me' | 'men'>, turn: number): number {
  const mine = v.me >= 0 ? v.side[v.me] : -1;
  const list = v.side.flatMap((s, i) => (!v.dead[i] && v.men[i] && (mine === -1 || s === mine) ? [i] : []));
  return list.length === 0 ? -1 : list[((turn % list.length) + list.length) % list.length]!;
}
