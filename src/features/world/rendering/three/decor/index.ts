import type { WorldLayout } from '../../../engine/types.ts';

import type { VenueDecor } from './types.ts';
import { buildCafeDecor } from './cafe.ts';
import { buildCinemaDecor } from './cinema.ts';
import { buildCourtroomDecor } from './courtroom.ts';
import { buildRestaurantDecor } from './restaurant.ts';
import { buildWeddingDecor } from './wedding.ts';

export { groundHeight } from './types.ts';
export { signText } from './signs.ts';
export { SOFT_SHAPES } from './types.ts';
export type { DecorGroup, DecorPart, DecorShape, DecorSign, VenueDecor } from './types.ts';

const BUILDERS: Readonly<Record<string, (layout: Pick<WorldLayout, 'venueId' | 'seats'>) => VenueDecor>> = {
  'wedding-registry-office': buildWeddingDecor,
  courtroom: buildCourtroomDecor,
  'cinema-hall': buildCinemaDecor,
  cafe: buildCafeDecor,
  restaurant: buildRestaurantDecor,
};

const cache = new Map<string, VenueDecor>();

/** The hand-placed decoration of a venue, or null for a venue that is still the plain blockout. */
export function decorFor(layout: Pick<WorldLayout, 'venueId' | 'seats'>): VenueDecor | null {
  const build = BUILDERS[layout.venueId];
  if (!build) return null;
  let decor = cache.get(layout.venueId);
  if (!decor) {
    decor = build(layout);
    cache.set(layout.venueId, decor);
  }
  return decor;
}
