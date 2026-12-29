import type { WorldLayout } from '../types.ts';

import { arcadeSeats } from './arcade.ts';
import { box, makeLayout, point, seatRow, spawnRows } from './builder.ts';
import { cafeSeats } from './cafe.ts';
import { cinemaSeats } from './cinemaHall.ts';
import { homeSeats } from './home.ts';
import { clubSeats } from './nightclub.ts';
import { venueSolids } from './solids.ts';
import { weddingSeats } from './weddingHall.ts';

/**
 * Spatial layouts for the venues one can enter, keyed by venue id (the ids of the Virtual Venue Engine).
 * Coordinates are metres, origin at the centre. Walls are added around the bounds for indoor venues.
 * These are blockouts: enough to walk around, sit, and find interaction points, not final art.
 */
export const BUILT_IN_LAYOUTS: readonly WorldLayout[] = [
  makeLayout({
    venueId: 'wedding-registry-office', width: 24, depth: 30, tier: 'medium', capacity: { default: 20, max: 20 }, theme: 'indoor',
    colliders: venueSolids('wedding-registry-office'),
    spawns: spawnRows(0, -8.4, 3, 2),
    seats: weddingSeats(),
    points: [point('altar', 'stage', 'Registry desk', 0, 10.2, 2.2, 'ceremony'), point('door', 'door', 'Entrance', 0, -14, 1.6), point('photo', 'photo', 'Photo wall', 9.2, -11.8, 1.8)],
  }),
  makeLayout({
    venueId: 'cinema-hall', width: 22, depth: 26, tier: 'medium', capacity: { default: 20, max: 20 }, theme: 'indoor',
    colliders: venueSolids('cinema-hall'),
    spawns: spawnRows(0, -4.6, 6, 1),
    seats: cinemaSeats(),
    points: [point('screen', 'screen', 'Screen', 0, 9.6, 3, 'screen'), point('door', 'door', 'Entrance', 0, -12, 1.6), point('snacks', 'shop', 'Snack bar', 7.4, -10.6, 1.8)],
  }),
  makeLayout({
    venueId: 'nightclub', width: 28, depth: 28, tier: 'medium', capacity: { default: 16, max: 16 }, theme: 'stage',
    colliders: venueSolids('nightclub'),
    // on the carpet between the ropes: the person on the door, the floor and the stage are all in the first picture
    spawns: spawnRows(0.1, -9.6, 2, 4, 0.12, 0.8),
    seats: clubSeats(),
    points: [point('dj', 'stage', 'DJ booth', 0, 8.6, 2.5, 'stage'), point('bar', 'bar', 'Bar', 8.6, -1.2, 2.4, 'bar'), point('door', 'door', 'Entrance', 0, -13, 1.6)],
  }),
  makeLayout({
    venueId: 'cafe', width: 13, depth: 13, tier: 'small', capacity: { default: 12, max: 12 }, theme: 'indoor',
    colliders: venueSolids('cafe'),
    spawns: spawnRows(-0.4, -3.9, 4, 1),
    seats: cafeSeats(),
    points: [point('counter', 'bar', 'Counter', 0, 3.3, 2, 'counter'), point('door', 'door', 'Entrance', 0, -6.0, 1.6), point('games', 'game', 'Game table', 0.2, 0, 1.6, 'tables')],
  }),
  makeLayout({
    venueId: 'game-arcade', width: 30, depth: 24, tier: 'medium', capacity: { default: 16, max: 16 }, theme: 'indoor',
    colliders: venueSolids('game-arcade'),
    spawns: spawnRows(0, -7.2, 6, 1),
    seats: arcadeSeats(),
    points: [point('cab1', 'game', 'Racing cabinet', -11.2, 0.9, 1.8, 'cabinets'), point('cab2', 'game', 'Fighting cabinet', 0, -3.6, 1.8, 'cabinets'), point('prize', 'shop', 'Prize counter', 11.4, 7.9, 2.4), point('arena', 'stage', 'Tournament floor', 0, 6.4, 2.4, 'tournament'), point('games', 'game', 'Game table', -10.4, -7.4, 2, 'tables')],
  }),
  makeLayout({
    venueId: 'home', width: 14, depth: 12, tier: 'small', capacity: { default: 8, max: 8 }, theme: 'indoor',
    colliders: venueSolids('home'),
    spawns: spawnRows(0, -1, 4, 1),
    seats: homeSeats(),
    points: [point('tv', 'screen', 'TV', -3.4, 4.5, 1.8, 'living-room'), point('door', 'door', 'Front door', 0, -5.2, 1.4), point('balcony', 'door', 'Balcony', 6.3, 0.2, 1.2, 'balcony'), point('games', 'game', 'Game table', -2.9, -3.3, 1.6, 'games')],
  }),
];

export { box, makeLayout, point, seatRow, spawnRows } from './builder.ts';
