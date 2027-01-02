import { EYE, REST } from '../engine/drakes.ts';
import type { MapId } from '../engine/maps.ts';
import { FLAG, HZ, TIME, type View } from '../engine/sim.ts';

/** What the words around the picture show. Coarse on purpose: a new object is only drawn when a number here changes. */
export interface DragonHud {
  ph: View['ph'];
  /** Seconds: into the phase, left in the match, until the glass comes back, left of the last brawl. */
  t: number; left: number; renew: number; brawl: number;
  /** Seats in the nest, first come first; everybody's way in twentieths; all seats from first to last. */
  order: number[]; way: number[]; ladder: number[];
  me: number;
  /** My place in the nest, 0 = not there. */
  place: number;
  out: boolean;
  /** How much of the wait for the next push is over, in eighths. */
  push: number;
  /** Attacks that are announced now: their kinds. */
  alarm: number[];
  map: MapId;
  /** What I carry; gold, bells or suns of everybody; of the two sides; the side I am on; the sun stone: -1 not there, -2 free, else who has it. */
  load: number; won: number[]; team: [number, number]; sun: number;
}
export function digest(v: View): DragonHud {
  const o = v.own;
  const way = v.way.map((w) => Math.round(w / 5));
  return {
    ph: v.ph, t: Math.ceil(v.t / HZ), left: Math.max(0, Math.ceil(v.left / HZ)), renew: Math.ceil(v.renew / HZ), brawl: Math.ceil(v.brawl / HZ),
    order: v.order, way, ladder: v.map === 'dragon' ? ladder(v.order, way) : v.won.map((_, i) => i).sort((a, b) => v.won[b]! - v.won[a]! || way[b]! - way[a]! || a - b), me: v.me, place: v.order.indexOf(v.me) + 1, out: !!o && (o.out > 0 || ((v.men[v.me]?.f ?? 0) & FLAG.out) !== 0),
    push: o ? Math.round((1 - Math.min(1, o.cp / TIME.pushAgain)) * 8) / 8 : 1,
    map: v.map, load: Math.floor((v.men[v.me]?.f ?? 0) / FLAG.load), won: v.won, team: v.team, sun: v.sun[4] > 0 ? -1 : v.sun[3] >= 0 ? v.sun[3] : -2,
    alarm: v.drakes.filter((d) => d.kind !== REST && d.t < d.warn + 8 && (v.map !== 'temple' || d.kind !== EYE)).map((d) => d.kind),
  };
}
/** Who is in the nest first, in the order of arrival; the others by the way they have come. */
export function ladder(order: readonly number[], way: readonly number[]): number[] {
  return [...order, ...way.map((_, i) => i).filter((i) => !order.includes(i)).sort((a, b) => way[b]! - way[a]! || a - b)];
}
/** Seats from first to last after the match. */
export const ranking = (score: readonly number[]): number[] => score.map((_, i) => i).sort((a, b) => score[b]! - score[a]! || a - b);
