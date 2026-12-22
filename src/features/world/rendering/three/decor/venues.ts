import { ARCADE_STAGE } from '../../../engine/layouts/arcade.ts';
import { BEACH_BAR, BEACH_RAISED } from '../../../engine/layouts/beach.ts';
import { CINEMA_TIERS } from '../../../engine/layouts/cinemaHall.ts';
import { CONCERT_RAISED } from '../../../engine/layouts/concertArena.ts';
import { COURT_DAIS, COURT_WITNESS_STAND } from '../../../engine/layouts/courtroom.ts';
import { FESTIVAL_RAISED } from '../../../engine/layouts/festival.ts';
import { CLUB_VIP } from '../../../engine/layouts/nightclub.ts';
import { PARK_RAISED } from '../../../engine/layouts/park.ts';
import { MALL_FLOOR, MALL_RAISED } from '../../../engine/layouts/shoppingMall.ts';
import { STADIUM_RAISED } from '../../../engine/layouts/stadium.ts';
import { WEDDING_STAGE } from '../../../engine/layouts/weddingHall.ts';
import type { RaisedArea } from '../../../engine/types.ts';

import type { DecorSign } from './types.ts';

const sign = (id: string, x: number, y: number, z: number, within = 13): DecorSign => ({ id, x, y, z, within });

/** Raised floors and signs of the dressed venues, by venue id. The raised areas are the same ones the scene files were built from. */
export const VENUES: Readonly<Record<string, { raised: readonly RaisedArea[]; signs: readonly DecorSign[] }>> = {
  'wedding-registry-office': { raised: [WEDDING_STAGE], signs: [sign('registrar-desk', 0, 1.75, 11.6), sign('photo-wall', 9.6, 2.9, -13), sign('guestbook', -8.4, 1.6, -12.6)] },
  courtroom: { raised: [COURT_DAIS, COURT_WITNESS_STAND], signs: [sign('court-bench', 0, 2.3, 9), sign('court-clerk', -3, 1.5, 6.2, 9), sign('court-prosecution', -3.8, 1.35, 3.6, 10), sign('court-defence', 3.8, 1.35, 3.6, 10), sign('court-witness', 6.7, 2.1, 5.5, 10)] },
  'concert-arena': { raised: CONCERT_RAISED, signs: [sign('concert-bar', -17.6, 2.7, -16.4), sign('concert-merch', 16.6, 2.7, -16.4), sign('concert-gate', 0, 3.2, -19.6)] },
  'cinema-hall': { raised: CINEMA_TIERS, signs: [sign('cinema-tickets', -8.4, 1.7, -10.8, 10), sign('cinema-snacks', 8.5, 1.9, -10.6, 10), sign('cinema-exit-left', -8.6, 3.05, -7.5, 9), sign('cinema-exit-right', 8.6, 3.05, -7.5, 9)] },
  nightclub: { raised: [CLUB_VIP], signs: [sign('club-dj', 0, 3.0, 10.6), sign('club-bar', 11.4, 2.5, -1.2), sign('club-vip', -11.4, 2.2, 0)] },
  cafe: { raised: [], signs: [sign('cafe-coffee', -1.6, 2.6, 6.3, 9), sign('cafe-sweets', 2.0, 1.75, 4.9, 9), sign('cafe-games', 4.9, 1.45, 3, 8)] },
  restaurant: { raised: [], signs: [sign('restaurant-reservations', 2.6, 1.6, -7.2, 9), sign('restaurant-kitchen', 0, 2.75, 7.2, 12), sign('restaurant-games', 7.6, 1.4, -5.6, 8)] },
  'game-arcade': { raised: [ARCADE_STAGE], signs: [sign('arcade-prizes', 12.2, 2.4, 8.6), sign('arcade-tournament', 0, 2.2, 9.4), sign('arcade-race', -13.6, 2.3, 0.9), sign('arcade-hoops', 13.6, 3.0, 0.4), sign('arcade-claw', 5.6, 2.1, 11.3, 10)] },
  'hotel-lobby': { raised: [], signs: [sign('lobby-desk', 0, 1.75, 9), sign('lobby-lift', 13.7, 2.75, 5.2), sign('lobby-games', -9.2, 1.35, 6.2, 9)] },
  home: { raised: [], signs: [sign('home-kitchen', 4.2, 1.6, 3.6, 7), sign('home-balcony', 6.9, 2.3, 0.2, 7), sign('home-games', -4.4, 1.35, -3.3, 7)] },
  'shopping-mall': {
    raised: MALL_RAISED,
    signs: [sign('mall-clothing', -16.7, 3.3, -4), sign('mall-tech', 16.7, 3.3, -4), sign('mall-escalator', 0, 2.4, -0.8), sign('mall-food', 0, MALL_FLOOR + 2.5, 14.2, 16), sign('mall-fountain', 0, 2.6, -7, 10)],
  },
  park: { raised: PARK_RAISED, signs: [sign('park-gate', 0, 4.4, -23, 16), sign('park-fountain', 0, 3.2, 1), sign('park-pond', -13, 1.2, 9, 16), sign('park-gazebo', 13, 3.6, 12, 16), sign('park-playground', 17, 3.2, -11, 16), sign('park-chess', 11, 1.4, -1.6, 9), sign('park-picnic', -14.2, 1.5, -7.2, 12)] },
  beach: { raised: BEACH_RAISED, signs: [sign('beach-bar', BEACH_BAR.x, 2.45, BEACH_BAR.z, 16), sign('beach-pier', 0, 1.9, 10.4, 14), sign('beach-volley', 14.5, 2.8, -4.6, 14), sign('beach-lifeguard', 21, 4.3, 6.4, 18), sign('beach-rental', 0, 3.1, -16.4, 12)] },
  stadium: { raised: STADIUM_RAISED, signs: [sign('stadium-gate', -28.4, 3.4, 0, 14), sign('stadium-north', 0, 1.9, 12.9, 13), sign('stadium-south', 0, 1.9, -12.9, 13)] },
  festival: { raised: FESTIVAL_RAISED, signs: [sign('festival-gate', 0, 6.9, -20, 16), sign('festival-food', -18.4, 3.9, -13, 15), sign('festival-market', 13.8, 3.1, -13.4, 15), sign('festival-wheel', 22.6, 2.2, 6, 16), sign('festival-mixer', 0, 2.55, 3.6, 10)] },
};
