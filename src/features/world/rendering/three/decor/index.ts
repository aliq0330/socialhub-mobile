import type { WorldLayout } from '../../../engine/types.ts';

import type { VenueDecor } from './types.ts';
import { buildArcadeDecor } from './arcade.ts';
import { buildCafeDecor } from './cafe.ts';
import { buildCinemaDecor } from './cinema.ts';
import { buildConcertDecor } from './concert.ts';
import { buildCourtroomDecor } from './courtroom.ts';
import { buildBeachDecor } from './beach.ts';
import { buildFestivalDecor } from './festival.ts';
import { buildHomeDecor } from './home.ts';
import { buildStadiumDecor } from './stadium.ts';
import { buildHotelLobbyDecor } from './hotelLobby.ts';
import { buildNightclubDecor } from './nightclub.ts';
import { buildParkDecor } from './park.ts';
import { buildRestaurantDecor } from './restaurant.ts';
import { buildShoppingMallDecor } from './shoppingMall.ts';
import { buildWeddingDecor } from './wedding.ts';

export { groundHeight } from './types.ts';
export { signText } from './signs.ts';
export { SOFT_SHAPES } from './types.ts';
export type { DecorGroup, DecorPart, DecorShape, DecorSign, DecorSway, SurfaceKind, VenueAtmosphere, VenueDecor, VenueFinish } from './types.ts';

const BUILDERS: Readonly<Record<string, (layout: Pick<WorldLayout, 'venueId' | 'seats'>) => VenueDecor>> = {
  'wedding-registry-office': buildWeddingDecor,
  courtroom: buildCourtroomDecor,
  'cinema-hall': buildCinemaDecor,
  cafe: buildCafeDecor,
  restaurant: buildRestaurantDecor,
  'concert-arena': buildConcertDecor,
  nightclub: buildNightclubDecor,
  'game-arcade': buildArcadeDecor,
  'hotel-lobby': buildHotelLobbyDecor,
  beach: buildBeachDecor,
  festival: buildFestivalDecor,
  home: buildHomeDecor,
  stadium: buildStadiumDecor,
  'shopping-mall': buildShoppingMallDecor,
  park: buildParkDecor,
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
