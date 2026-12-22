import { SEAT_TOPS } from '../../../engine/layouts/solids.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import type { VenueDecor } from './types.ts';
import { VENUES } from './venues.ts';

export { signText } from './signs.ts';
export { groundHeight } from './types.ts';
export type { DecorSign, VenueDecor } from './types.ts';

/** Seat height of a plain chair, for a seat the scene file does not list. */
export const PLAIN_SEAT_HEIGHT = 0.45;

const cache = new Map<string, VenueDecor>();

/** Raised floors, seat heights and signs of a dressed venue, or null for a venue without a scene (it is drawn as a plain room). */
export function decorFor(layout: Pick<WorldLayout, 'venueId'>): VenueDecor | null {
  const v = VENUES[layout.venueId];
  if (!v) return null;
  let decor = cache.get(layout.venueId);
  if (!decor) {
    const tops = SEAT_TOPS[layout.venueId] ?? {};
    decor = { venueId: layout.venueId, raised: v.raised, signs: v.signs, seatTop: (id) => tops[id] ?? PLAIN_SEAT_HEIGHT };
    cache.set(layout.venueId, decor);
  }
  return decor;
}
