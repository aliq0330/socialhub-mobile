import type { ArenaSettings } from '../../../kit/arena/types.ts';
import { placeOf } from '../../../kit/arena/place.ts';

/**
 * Where it is played: four squares of the same size with the same goals and bridges, each with something of its own. What happens by itself (the crane) is read
 * off the step counter, so that every phone knows it without being told.
 */
export const PLACE_IDS = ['street', 'winter', 'harbor', 'moon'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];
/** The place of a match by its number. Rooms from before there was a choice are in the street. */
export const placeIn = (settings: ArenaSettings): number => PLACE_IDS.indexOf(placeOf(settings, PLACE_IDS, 'street'));

export interface Ground {
  /** Parts of the usual weight of people and of the ball. */
  fall: number; ball: number;
  /** How quickly feet take hold, running and stopping (0..1 a step). */
  grip: number; stop: number;
  /** What is left of the ball's speed after the floor and after a house. */
  floor: number; wall: number;
  /** How much the ball grows for every metre it rolls, 0..1 of `GROW`. */
  snow: number;
}
export const GROUNDS: readonly Ground[] = [
  { fall: 1, ball: 1, grip: 0.26, stop: 0.34, floor: 0.58, wall: 0.72, snow: 0 },
  // trodden snow: feet slip a little, the ball gathers snow and bounces less
  { fall: 1, ball: 1, grip: 0.17, stop: 0.13, floor: 0.46, wall: 0.62, snow: 0.0085 },
  { fall: 1, ball: 1, grip: 0.26, stop: 0.34, floor: 0.58, wall: 0.76, snow: 0 },
  // the moon: long jumps, a ball that sails
  { fall: 0.5, ball: 0.44, grip: 0.24, stop: 0.3, floor: 0.7, wall: 0.8, snow: 0 },
];
/** How much bigger the ball can get in the snow, metres of its radius; how much slower it is then. */
export const GROW = { size: 1.3, heavy: 0.2, burst: 0.55 } as const;

const HZ = 30;
/** The crane of the harbour: now and then it takes the ball out of the crowd, carries it to the middle and lets it go. A shot knocks it out of the claw. */
export const CRANE = { every: 38 * HZ, first: 26 * HZ, warn: 3 * HZ, lasts: 90, high: 17, speed: 21, edge: 50 } as const;
/** Steps until the crane takes the ball, counted in steps of the match; 0 = now. */
export const craneIn = (k: number): number => { const t = (k - CRANE.first) % CRANE.every; return k < CRANE.first ? CRANE.first - k : t === 0 ? 0 : CRANE.every - t; };

/**
 * Three hooks, chosen freely before every kick-off: how far they reach for a house and for the ball, how hard they pull the ball, how quickly the rope is taken in,
 * how much one keeps of the speed when letting go, and how high that throws one up.
 */
export interface Hook { swing: number; ball: number; force: number; reel: number; keep: number; lift: number }
export const HOOK_IDS = ['long', 'fast', 'double'] as const;
export type HookId = (typeof HOOK_IDS)[number];
export const HOOKS: readonly Hook[] = [
  { swing: 68, ball: 56, force: 0.9, reel: 5, keep: 1.05, lift: 6 },
  { swing: 50, ball: 38, force: 1, reel: 9, keep: 1.15, lift: 8 },
  { swing: 54, ball: 42, force: 1.35, reel: 5.5, keep: 1.06, lift: 6 },
];
/** Together on the ball: this much stronger for every hand with two, and with three: the giant pull. */
export const TOGETHER = [1, 1, 1.4, 1.75, 1.75] as const;
