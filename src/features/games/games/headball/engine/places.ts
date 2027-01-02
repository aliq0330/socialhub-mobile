import { HZ, draw, note } from '../../../kit/arena/types.ts';
import { placeOf } from '../../../kit/arena/place.ts';
import type { HeadState } from './sim.ts';

/**
 * Four pitches, and each plays a little differently (docs/HEADBALL.md): in the `street` the wire behind the goals swallows a ball, over the `roof` the wind blows now
 * this way and now that, in the `winter` feet slide and the ball hardly jumps. The `stadium` is the plain game; how it looks is everybody's own choice.
 */
export type PlaceId = 'street' | 'roof' | 'winter' | 'stadium';
export const PLACE_IDS: readonly PlaceId[] = ['street', 'roof', 'winter', 'stadium'];
export interface Rules { /** What is left of the speed after the side wall, and after the ground. */ wall: number; bounce: number; roll: number; /** How fast feet find hold. */ grip: number; wind: boolean }
export const RULES: Readonly<Record<PlaceId, Rules>> = {
  street: { wall: 0.3, bounce: 0.72, roll: 0.985, grip: 42, wind: false },
  roof: { wall: 0.7, bounce: 0.72, roll: 0.985, grip: 42, wind: true },
  winter: { wall: 0.7, bounce: 0.5, roll: 0.998, grip: 13, wind: false },
  stadium: { wall: 0.7, bounce: 0.72, roll: 0.985, grip: 42, wind: false },
};
export const pitchOf = (settings: Readonly<Record<string, unknown>>): PlaceId => placeOf(settings, PLACE_IDS, 'stadium');
/** A state from an older server says nothing about its place. */
export const rulesOf = (s: Pick<HeadState, 'at'>): Rules => RULES[PLACE_IDS[s.at ?? 3] ?? 'stadium'];

/** Wind: the flag lifts first (`WARN`), then it blows; every gust comes from the other side, so that it is fair. */
export type Wind = [dir: number, left: number];
export const GUST = 5 * HZ;
export const WARN = Math.round(1.1 * HZ);
const PUSH = 3.4;
export const calm = (s: HeadState): Wind => [draw(s) < 0.5 ? -2 : 2, Math.round((4 + draw(s) * 3) * HZ)];
/** -1..1: how hard it blows now; the flag shows it from the first breath on. */
export function windOf(s: Pick<HeadState, 'air'>): { flag: number; push: number } {
  const [dir, left] = s.air ?? [0, 0];
  if (Math.abs(dir) !== 1) return { flag: 0, push: 0 };
  const since = GUST - left;
  return { flag: dir * Math.min(1, since / 30, left / 30), push: since < WARN ? 0 : dir * PUSH * Math.min(1, (since - WARN) / 20, left / 30) };
}
/** One step of the wind. 2 and -2 stand for "calm, and the next gust blows that way". */
export function blow(s: HeadState): number {
  if (!s.air || !rulesOf(s).wind) return 0;
  s.air[1] -= 1;
  if (s.air[1] <= 0) {
    const d = s.air[0];
    if (Math.abs(d) === 2) { s.air = [d / 2, GUST]; note(s, 'wind', d / 2, 0, 1); } else s.air = [-d * 2, Math.round((5 + draw(s) * 4) * HZ)];
  }
  return windOf(s).push;
}
