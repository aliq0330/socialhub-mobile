import type { WorldLayout } from '../types.ts';

import { arcadeSeats } from './arcade.ts';
import { BEACH_COLLIDERS, beachSeats } from './beach.ts';
import { box, makeLayout, point, seatRow, spawnRing } from './builder.ts';
import { cafeSeats } from './cafe.ts';
import { concertSeats } from './concertArena.ts';
import { cinemaSeats } from './cinemaHall.ts';
import { courtroomSeats } from './courtroom.ts';
import { FESTIVAL_COLLIDERS, festivalSeats } from './festival.ts';
import { homeSeats } from './home.ts';
import { lobbySeats } from './hotelLobby.ts';
import { clubSeats } from './nightclub.ts';
import { venueSolids } from './solids.ts';
import { STADIUM_COLLIDERS, stadiumSeats } from './stadium.ts';
import { MALL_COLLIDERS, mallSeats } from './shoppingMall.ts';
import { PARK_COLLIDERS, parkSeats } from './park.ts';
import { restaurantSeats } from './restaurant.ts';
import { weddingSeats } from './weddingHall.ts';

/**
 * Spatial layouts for the 15 built-in venues, keyed by venue id (the ids of the Virtual Venue Engine).
 * Coordinates are metres, origin at the centre. Walls are added around the bounds for indoor venues.
 * These are blockouts: enough to walk around, sit, and find interaction points, not final art.
 */
export const BUILT_IN_LAYOUTS: readonly WorldLayout[] = [
  makeLayout({
    venueId: 'wedding-registry-office', width: 24, depth: 30, tier: 'medium', capacity: { default: 25, max: 60 }, theme: 'indoor',
    colliders: venueSolids('wedding-registry-office'),
    spawns: spawnRing(0, -11, 2.6, 6),
    seats: weddingSeats(),
    points: [point('altar', 'stage', 'Registry desk', 0, 10.2, 2.2, 'ceremony'), point('door', 'door', 'Entrance', 0, -14, 1.6), point('photo', 'photo', 'Photo wall', 9.2, -11.8, 1.8)],
  }),
  makeLayout({
    venueId: 'courtroom', width: 20, depth: 22, tier: 'medium', capacity: { default: 25, max: 50 }, theme: 'indoor',
    colliders: venueSolids('courtroom'),
    spawns: spawnRing(0, -7, 3.5, 6),
    seats: courtroomSeats(),
    points: [point('bench', 'stage', 'Judge’s bench', 0, 6.0, 2.2, 'bench'), point('door', 'door', 'Entrance', 0, -10, 1.6), point('witness', 'info', 'Witness stand', 6.7, 4.7, 1.6)],
  }),
  makeLayout({
    venueId: 'concert-arena', width: 40, depth: 40, tier: 'large', capacity: { default: 50, max: 100 }, theme: 'stage',
    colliders: venueSolids('concert-arena'),
    spawns: spawnRing(0, -9, 6, 10),
    seats: concertSeats(),
    points: [point('stage', 'stage', 'Main stage', 0, 8.6, 4, 'stage'), point('bar', 'bar', 'Bar', -15.6, -16, 2.5), point('door', 'door', 'Gate', 0, -19, 2)],
  }),
  makeLayout({
    venueId: 'cinema-hall', width: 22, depth: 26, tier: 'medium', capacity: { default: 25, max: 60 }, theme: 'indoor',
    colliders: venueSolids('cinema-hall'),
    spawns: spawnRing(0, -10.4, 1.7, 6),
    seats: cinemaSeats(),
    points: [point('screen', 'screen', 'Screen', 0, 9.6, 3, 'screen'), point('door', 'door', 'Entrance', 0, -12, 1.6), point('snacks', 'shop', 'Snack bar', 7.4, -10.6, 1.8)],
  }),
  makeLayout({
    venueId: 'nightclub', width: 28, depth: 28, tier: 'medium', capacity: { default: 30, max: 80 }, theme: 'stage',
    colliders: venueSolids('nightclub'),
    spawns: spawnRing(0, -4, 4, 8),
    seats: clubSeats(),
    points: [point('dj', 'stage', 'DJ booth', 0, 8.6, 2.5, 'stage'), point('bar', 'bar', 'Bar', 8.6, -1.2, 2.4, 'bar'), point('door', 'door', 'Entrance', 0, -13, 1.6)],
  }),
  makeLayout({
    venueId: 'cafe', width: 14, depth: 14, tier: 'small', capacity: { default: 12, max: 24 }, theme: 'indoor',
    colliders: venueSolids('cafe'),
    spawns: spawnRing(0, -4.5, 1.8, 4),
    seats: cafeSeats(),
    points: [point('counter', 'bar', 'Counter', 0, 4, 2, 'counter'), point('door', 'door', 'Entrance', 0, -6.5, 1.6), point('games', 'game', 'Game table', 3.9, 3, 1.6, 'tables')],
  }),
  makeLayout({
    venueId: 'restaurant', width: 22, depth: 20, tier: 'small', capacity: { default: 16, max: 32 }, theme: 'indoor',
    colliders: venueSolids('restaurant'),
    spawns: spawnRing(-0.6, -4.2, 1.6, 5),
    seats: restaurantSeats(),
    points: [point('host', 'info', 'Host stand', 1.6, -6.4, 1.4), point('kitchen', 'bar', 'Kitchen pass', 0, 5.4, 2), point('games', 'game', 'Game table', 6.2, -5.6, 1.8, 'games')],
  }),
  makeLayout({
    venueId: 'park', width: 50, depth: 50, tier: 'large', capacity: { default: 40, max: 100 }, theme: 'outdoor', walls: false,
    colliders: [...PARK_COLLIDERS],
    spawns: spawnRing(0, -14, 4, 10),
    seats: parkSeats(),
    points: [point('pond', 'info', 'Pond', -11, 4.2, 6, 'pond'), point('pavilion', 'bench', 'Pavilion', 12, 8, 4, 'pavilion'), point('gate', 'door', 'Park gate', 0, -23, 2), point('games', 'game', 'Game table', 8.4, -2, 2.5, 'lawn')],
  }),
  makeLayout({
    venueId: 'stadium', width: 60, depth: 44, tier: 'large', capacity: { default: 50, max: 100 }, theme: 'outdoor', walls: false,
    colliders: [...STADIUM_COLLIDERS],
    spawns: spawnRing(-26, 0, 2, 8),
    seats: stadiumSeats(),
    points: [point('pitch', 'game', 'Centre circle', 0, 0, 5, 'field'), point('gate', 'door', 'Main gate', -27.5, 0, 2)],
  }),
  makeLayout({
    venueId: 'game-arcade', width: 30, depth: 24, tier: 'medium', capacity: { default: 20, max: 50 }, theme: 'indoor',
    colliders: venueSolids('game-arcade'),
    spawns: spawnRing(0, -8.6, 2, 6),
    seats: arcadeSeats(),
    points: [point('cab1', 'game', 'Racing cabinet', -11.2, 0.9, 1.8, 'cabinets'), point('cab2', 'game', 'Fighting cabinet', 0, -3.6, 1.8, 'cabinets'), point('prize', 'shop', 'Prize counter', 11.4, 7.9, 2.4), point('arena', 'stage', 'Tournament floor', 0, 6.4, 2.4, 'tournament'), point('games', 'game', 'Game table', -10.4, -7.4, 2, 'tables')],
  }),
  makeLayout({
    venueId: 'shopping-mall', width: 44, depth: 30, tier: 'large', capacity: { default: 30, max: 100 }, theme: 'indoor',
    colliders: [...MALL_COLLIDERS],
    spawns: spawnRing(0, -6, 5, 8),
    seats: mallSeats(),
    points: [point('shop1', 'shop', 'Clothing store', -14, 8, 2), point('shop2', 'shop', 'Electronics', 14, 8, 2), point('fountain', 'info', 'Fountain', 0, -2.6, 3), point('door', 'door', 'Entrance', 0, -14, 2)],
  }),
  makeLayout({
    venueId: 'beach', width: 50, depth: 36, tier: 'large', capacity: { default: 30, max: 80 }, theme: 'water', walls: false,
    colliders: [...BEACH_COLLIDERS],
    spawns: spawnRing(0, -6, 6, 8),
    seats: beachSeats(),
    points: [point('bar', 'bar', 'Beach bar', -17, -8.4, 3, 'beach-bar'), point('shore', 'info', 'Shoreline', 0, 9.5, 4, 'shore'), point('volley', 'game', 'Volleyball net', 10.8, -4, 3)],
  }),
  makeLayout({
    venueId: 'hotel-lobby', width: 28, depth: 24, tier: 'medium', capacity: { default: 20, max: 50 }, theme: 'indoor',
    colliders: venueSolids('hotel-lobby'),
    spawns: spawnRing(0, -7, 3, 6),
    seats: lobbySeats(),
    points: [point('desk', 'info', 'Reception', 0, 7.2, 2.2, 'lobby'), point('lift', 'door', 'Lift to rooftop', 12.6, 5.2, 1.8, 'rooftop'), point('door', 'door', 'Entrance', 0, -10.8, 1.6), point('games', 'game', 'Game table', -7.8, 6.2, 2, 'lobby')],
  }),
  makeLayout({
    venueId: 'home', width: 14, depth: 12, tier: 'small', capacity: { default: 8, max: 15 }, theme: 'indoor',
    colliders: venueSolids('home'),
    spawns: spawnRing(0, -2.4, 1.3, 4),
    seats: homeSeats(),
    points: [point('tv', 'screen', 'TV', -3.4, 4.5, 1.8, 'living-room'), point('door', 'door', 'Front door', 0, -5.2, 1.4), point('balcony', 'door', 'Balcony', 6.3, 0.2, 1.2, 'balcony'), point('games', 'game', 'Game table', -2.9, -3.3, 1.6, 'games')],
  }),
  makeLayout({
    venueId: 'festival', width: 56, depth: 44, tier: 'large', capacity: { default: 50, max: 100 }, theme: 'outdoor', walls: false,
    colliders: [...FESTIVAL_COLLIDERS],
    spawns: spawnRing(0, -3, 6, 10),
    seats: festivalSeats(),
    points: [point('stage', 'stage', 'Main stage', 0, 13, 4, 'main-stage'), point('food', 'shop', 'Food trucks', -13.5, -9.4, 3, 'food-trucks'), point('gate', 'door', 'Gate', 0, -20, 2)],
  }),
];

export { box, makeLayout, point, seatRow, spawnRing } from './builder.ts';
