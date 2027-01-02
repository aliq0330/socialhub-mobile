import { placeOf } from '../../../kit/arena/place.ts';

import { MUSEUM } from './museum.ts';
import { SCHOOL } from './school.ts';
import { TOYSHOP } from './toyshop.ts';
import { worldOf, type Plan, type World } from './world.ts';

/** Where a match is played. The order is the number sent over the line. */
export const PLACE_IDS = ['school', 'museum', 'toyshop'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];
const PLANS: Readonly<Record<PlaceId, Plan>> = { school: SCHOOL, museum: MUSEUM, toyshop: TOYSHOP };
const made = new Map<number, World>();
/** Worked out when it is first needed, then kept. */
export function worldAt(at: number): World {
  let w = made.get(at);
  if (!w) { w = worldOf(PLANS[PLACE_IDS[at] ?? 'school']); made.set(at, w); }
  return w;
}
/** The place of a match; rooms from before the other two were built play in the school. */
export const placeIn = (settings: Readonly<Record<string, unknown>>): number => PLACE_IDS.indexOf(placeOf(settings, PLACE_IDS, 'school'));
