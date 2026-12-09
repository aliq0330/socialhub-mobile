import type { VenueDefinition } from '../venue-core/types.ts';
import type { VenueRegistry } from '../venue-registry/registry.ts';
import { cafe } from './cafe.ts';
import { cinemaHall } from './cinema-hall.ts';
import { concertArena } from './concert-arena.ts';
import { courtroom } from './courtroom.ts';
import { nightclub } from './nightclub.ts';
import { park } from './park.ts';
import { restaurant } from './restaurant.ts';
import { stadium } from './stadium.ts';
import { weddingRegistryOffice } from './wedding-registry-office.ts';

export const VENUE_TYPE_IDS = {
  wedding: 'wedding-registry-office',
  courtroom: 'courtroom',
  concert: 'concert-arena',
  cinema: 'cinema-hall',
  nightclub: 'nightclub',
  cafe: 'cafe',
  restaurant: 'restaurant',
  park: 'park',
  stadium: 'stadium',
} as const;

/** Featured venues first, in the order shown in discovery. */
export const BUILT_IN_VENUES: readonly VenueDefinition[] = [
  weddingRegistryOffice,
  courtroom,
  concertArena,
  cinemaHall,
  nightclub,
  cafe,
  restaurant,
  park,
  stadium,
];

export function registerBuiltInVenues(registry: VenueRegistry): void {
  for (const definition of BUILT_IN_VENUES) {
    const result = registry.registerVenue(definition, 'builtin');
    if (!result.ok) throw new Error(`Built-in venue "${definition.id}" is invalid: ${result.error.message}`);
  }
}

export { cafe, cinemaHall, concertArena, courtroom, nightclub, park, restaurant, stadium, weddingRegistryOffice };
