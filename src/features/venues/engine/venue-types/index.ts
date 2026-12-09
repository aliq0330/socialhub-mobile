import type { VenueDefinition } from '../venue-core/types.ts';
import type { VenueRegistry } from '../venue-registry/registry.ts';
import { beach } from './beach.ts';
import { festival } from './festival.ts';
import { gameArcade } from './game-arcade.ts';
import { home } from './home.ts';
import { hotelLobby } from './hotel-lobby.ts';
import { shoppingMall } from './shopping-mall.ts';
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
  arcade: 'game-arcade',
  mall: 'shopping-mall',
  beach: 'beach',
  hotel: 'hotel-lobby',
  home: 'home',
  festival: 'festival',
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
  gameArcade,
  shoppingMall,
  beach,
  hotelLobby,
  home,
  festival,
];

export function registerBuiltInVenues(registry: VenueRegistry): void {
  for (const definition of BUILT_IN_VENUES) {
    const result = registry.registerVenue(definition, 'builtin');
    if (!result.ok) throw new Error(`Built-in venue "${definition.id}" is invalid: ${result.error.message}`);
  }
}

export { beach, cafe, cinemaHall, festival, gameArcade, home, hotelLobby, shoppingMall, concertArena, courtroom, nightclub, park, restaurant, stadium, weddingRegistryOffice };
