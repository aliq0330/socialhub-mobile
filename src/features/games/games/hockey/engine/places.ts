import { placeOf } from '../../../kit/arena/place.ts';
import { HZ } from '../../../kit/arena/types.ts';
import { TAU, sin } from '../../../kit/physics/num.ts';

/** The four tables of air hockey: size, goals and rules are the same everywhere, each does one thing to the puck. Rooms from before the choice are in the arcade. */
export const PLACES = ['arcade', 'lake', 'orbit', 'deep'] as const;
export type Place = (typeof PLACES)[number];
export const placeFor = (settings: Readonly<Record<string, unknown>>): Place => placeOf(settings, PLACES, 'arcade');

/** The lake: the puck scratches the ice, and its old scratches hold it a little. One mark is set every `MARK_STEPS`, the newest `MARK_MOST` stay. */
export const MARK_STEPS = 4;
export const MARK_MOST = 36;
/** A mark holds the puck once it is this many steps old, so that nobody is slowed by the line they are drawing. */
export const MARK_AGE = 75;
export const MARK_R = 0.035;
export const MARK_DRAG = 1.5;

/** The orbit: a small planet over the middle bends the way of the puck. */
export const PULL = 0.055;
export const PULL_SOFT = 0.07;

/** The deep: two jellyfish swim along the sides; a board near one throws the puck back faster. */
export const JELLY_R = 0.13;
export const JELLY_KICK = 1.45;
export const JELLY_LEAST = 1.35;
export const jellyAt = (n: 0 | 1, k: number): number => 0.52 * sin((k / (7 * HZ)) * TAU + (n === 0 ? 0 : TAU / 2));

/** Mallets to choose before the whistle, the same for everybody: how big, how fast the arm, how hard and how fast the puck flies off. */
export const CLUBS = ['even', 'heavy', 'light', 'wide'] as const;
export type Club = (typeof CLUBS)[number];
export const CLUB: readonly { size: number; arm: number; give: number; top: number }[] = [
  { size: 1, arm: 1, give: 0.85, top: 1 }, { size: 1, arm: 0.6, give: 1.08, top: 1.12 }, { size: 0.95, arm: 1.35, give: 0.84, top: 0.98 }, { size: 1.22, arm: 0.78, give: 0.66, top: 0.92 },
];
/** So many saves in a row without a goal against one load a fast puck: the next shot flies faster than the table allows. */
export const SAVES_FOR_FAST = 3;
export const FAST = 1.38;
