import { placeOf } from '../../../kit/arena/place.ts';

import { POLAR } from './polar.ts';
import { SHIP } from './ship.ts';
import { SUBMARINE } from './submarine.ts';
import { worldOf, type Plan, type World } from './world.ts';

/** Where a match is played. The order is the number sent over the line. */
export const PLACE_IDS = ['ship', 'polar', 'submarine'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];
const PLANS: Readonly<Record<PlaceId, Plan>> = { ship: SHIP, polar: POLAR, submarine: SUBMARINE };
const made = new Map<number, World>();
/** Worked out when it is first needed, then kept. */
export function worldAt(at: number): World {
  let w = made.get(at);
  if (!w) { w = worldOf(PLANS[PLACE_IDS[at] ?? 'ship']); made.set(at, w); }
  return w;
}
/** The place of a match; rooms from before the other two were built play on the ship. */
export const placeIn = (settings: Readonly<Record<string, unknown>>): number => PLACE_IDS.indexOf(placeOf(settings, PLACE_IDS, 'ship'));
