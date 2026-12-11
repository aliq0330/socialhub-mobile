import type { WorldLayout } from '../../../engine/types.ts';

import type { VenueDecor } from './types.ts';
import { buildWeddingDecor } from './wedding.ts';

export { groundHeight } from './types.ts';
export { signText } from './signs.ts';
export { SOFT_SHAPES } from './types.ts';
export type { DecorGroup, DecorPart, DecorShape, DecorSign, VenueDecor } from './types.ts';

const cache = new Map<string, VenueDecor>();

/** The hand-placed decoration of a venue, or null for a venue that is still the plain blockout. */
export function decorFor(layout: Pick<WorldLayout, 'venueId' | 'seats'>): VenueDecor | null {
  if (layout.venueId !== 'wedding-registry-office') return null;
  let decor = cache.get(layout.venueId);
  if (!decor) {
    decor = buildWeddingDecor(layout);
    cache.set(layout.venueId, decor);
  }
  return decor;
}
