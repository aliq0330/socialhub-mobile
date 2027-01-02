import type { ArenaSettings } from '../../../kit/arena/types.ts';
import { placeOf } from '../../../kit/arena/place.ts';

/**
 * Where it is played: four courts of the same size and with the same lines, each with ground of its own. Everything that happens by itself (waves, blowers) is
 * read off the step counter, so that every phone knows it without being told.
 */
export const PLACE_IDS = ['gym', 'beach', 'roof', 'ice'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];
/** The place of a match by its number. Rooms from before there was a choice are in the hall. */
export const placeIn = (settings: ArenaSettings): number => PLACE_IDS.indexOf(placeOf(settings, PLACE_IDS, 'gym'));

export interface Ground {
  /** Parts of the usual running speed and of the slide; how quickly feet take hold (0..1 a step); how well a slide lasts. */
  run: number; slide: number; grip: number; glide: number;
  /** The ball: what is left of it after the floor, after the boards; how soon it stops rolling. */
  floor: number; wall: number; roll: number;
}
export const GROUNDS: readonly Ground[] = [
  { run: 1, slide: 1, grip: 0.3, glide: 0.965, floor: 0.62, wall: 0.5, roll: 0.9 },
  // sand: feet and balls sink in a little
  { run: 0.92, slide: 0.86, grip: 0.3, glide: 0.95, floor: 0.34, wall: 0.4, roll: 1.7 },
  // rubber on a roof, a tight net around it
  { run: 1, slide: 1, grip: 0.3, glide: 0.965, floor: 0.68, wall: 0.72, roll: 0.9 },
  // ice: whoever keeps going gets fast, and stopping takes time
  { run: 1.22, slide: 1.12, grip: 0.075, glide: 0.988, floor: 0.55, wall: 0.8, roll: 0.22 },
];

const HZ = 30;
/** The sea lies at the right side (x > 0) of the beach: a wave runs up that far, and takes the balls it reaches back into the field. */
export const WAVE = { every: 20 * HZ, first: 11 * HZ, warn: 2 * HZ, lasts: 4 * HZ, reach: 3.4, edge: 5.2, slow: 0.68, push: 3.4 } as const;
/** How far the water stands on the court now, metres in from the right line; 0 = dry. */
export function water(k: number): number {
  const t = (k - WAVE.first) % WAVE.every;
  if (k < WAVE.first || t >= WAVE.lasts) return 0;
  const u = t / WAVE.lasts;
  // up quickly, back slowly
  return WAVE.reach * (u < 0.3 ? (u / 0.3) * (2 - u / 0.3) : 1 - ((u - 0.3) / 0.7) ** 2);
}
/** A wave is about to come. */
export const waveSoon = (k: number): boolean => { const t = k - WAVE.first; return ((t % WAVE.every) + WAVE.every) % WAVE.every >= WAVE.every - WAVE.warn; };

/** Blowers in the roof: two pairs that take turns; what flies over an open one is blown up, and whoever jumps there jumps high. */
export const VENTS = { at: [[-2.7, 4.4], [2.7, -4.4], [2.7, 4.4], [-2.7, -4.4]], r: 0.85, on: 4 * HZ, every: 11 * HZ, lift: 27, top: 7, jump: 1.32, high: 4 } as const;
/** Does blower `i` blow now? */
export const blows = (k: number, i: number): boolean => ((k + (i < 2 ? 0 : VENTS.every >> 1)) % VENTS.every) < VENTS.on;
/** The blower under this point that is open right now, -1 = none. */
export function ventAt(k: number, x: number, z: number): number {
  for (let i = 0; i < VENTS.at.length; i += 1) { const [a, b] = VENTS.at[i]!; if ((x - a) * (x - a) + (z - b) * (z - b) < VENTS.r * VENTS.r) return blows(k, i) ? i : -1; }
  return -1;
}

/** Balls with a trick; one of them comes into play with every round. Its number is sent with the ball. */
export const BALL_KINDS = ['plain', 'boomerang', 'twin', 'heavy', 'bouncer'] as const;
