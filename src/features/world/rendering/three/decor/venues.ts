import { ARCADE_STAGE } from '../../../engine/layouts/arcade.ts';
import { CINEMA_TIERS } from '../../../engine/layouts/cinemaHall.ts';
import { CLUB_RAISED } from '../../../engine/layouts/nightclub.ts';
import { WEDDING_STAGE } from '../../../engine/layouts/weddingHall.ts';
import type { RaisedArea } from '../../../engine/types.ts';

import type { DecorSign } from './types.ts';

const sign = (id: string, x: number, y: number, z: number, within = 13): DecorSign => ({ id, x, y, z, within });

/** Raised floors and signs of the dressed venues, by venue id. The raised areas are the same ones the scene files were built from. */
export const VENUES: Readonly<Record<string, { raised: readonly RaisedArea[]; signs: readonly DecorSign[] }>> = {
  'wedding-registry-office': { raised: [WEDDING_STAGE], signs: [sign('registrar-desk', 0, 1.75, 11.6), sign('photo-wall', 9.6, 2.9, -13), sign('guestbook', -8.4, 1.6, -12.6)] },
  'cinema-hall': { raised: CINEMA_TIERS, signs: [sign('cinema-tickets', -8.4, 1.7, -10.8, 10), sign('cinema-snacks', 8.5, 1.9, -10.6, 10), sign('cinema-exit-left', -8.6, 3.05, -7.5, 9), sign('cinema-exit-right', 8.6, 3.05, -7.5, 9)] },
  nightclub: { raised: CLUB_RAISED, signs: [sign('club-dj', 0, 3.0, 10.6), sign('club-bar', 11.4, 2.5, -1.2), sign('club-vip', -11.4, 2.2, 0)] },
  cafe: { raised: [], signs: [sign('cafe-coffee', 0, 2.75, 6.2, 9), sign('cafe-sweets', 1.2, 1.75, 4.6, 9), sign('cafe-games', 6.1, 2.6, 0.9, 8)] },
  'game-arcade': { raised: [ARCADE_STAGE], signs: [sign('arcade-prizes', 12.2, 2.4, 8.6), sign('arcade-tournament', 0, 2.2, 9.4), sign('arcade-race', -13.6, 2.3, 0.9), sign('arcade-hoops', 13.6, 3.0, 0.4), sign('arcade-claw', 5.6, 2.1, 11.3, 10)] },
  home: { raised: [], signs: [sign('home-kitchen', 4.2, 1.6, 3.6, 7), sign('home-balcony', 6.9, 2.3, 0.2, 7), sign('home-games', -4.4, 1.35, -3.3, 7)] },
};
