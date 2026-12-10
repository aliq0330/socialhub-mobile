import type { WorldLayout } from '../types.ts';

import { box, makeLayout, point, seatRow, spawnRing } from './builder.ts';

/**
 * Spatial layouts for the 15 built-in venues, keyed by venue id (the ids of the Virtual Venue Engine).
 * Coordinates are metres, origin at the centre. Walls are added around the bounds for indoor venues.
 * These are blockouts: enough to walk around, sit, and find interaction points, not final art.
 */
export const BUILT_IN_LAYOUTS: readonly WorldLayout[] = [
  makeLayout({
    venueId: 'wedding-registry-office', width: 18, depth: 24, tier: 'medium', capacity: { default: 25, max: 60 }, theme: 'indoor',
    colliders: [box(0, 9, 6, 2.5), box(-4.5, 9, 1, 1), box(4.5, 9, 1, 1)],
    spawns: spawnRing(0, -8, 3, 6),
    seats: [...seatRow('l', 6, -4.5, -2, 0, 1.6, 0, 'seating'), ...seatRow('r', 6, 4.5, -2, 0, 1.6, 0, 'seating')],
    points: [point('altar', 'stage', 'Registry desk', 0, 6.5, 2.2, 'ceremony'), point('door', 'door', 'Entrance', 0, -11, 1.6), point('photo', 'photo', 'Photo wall', -7, 2, 1.5)],
  }),
  makeLayout({
    venueId: 'courtroom', width: 20, depth: 22, tier: 'medium', capacity: { default: 25, max: 50 }, theme: 'indoor',
    colliders: [box(0, 6, 8, 1.2), box(-6, 8, 3, 1.2), box(6, 8, 3, 1.2), box(0, 1.5, 12, 0.6)],
    spawns: spawnRing(0, -7, 3.5, 6),
    seats: [...seatRow('a', 6, -5, -4, 2, 0, 0, 'gallery'), ...seatRow('b', 6, -5, -6, 2, 0, 0, 'gallery')],
    points: [point('bench', 'stage', 'Judge’s bench', 0, 4.8, 2, 'bench'), point('door', 'door', 'Entrance', 0, -10, 1.6), point('witness', 'info', 'Witness stand', 5, 4, 1.4)],
  }),
  makeLayout({
    venueId: 'concert-arena', width: 40, depth: 40, tier: 'large', capacity: { default: 50, max: 100 }, theme: 'stage',
    colliders: [box(0, 16, 16, 6)],
    spawns: spawnRing(0, -10, 8, 10),
    seats: seatRow('v', 6, -9, -17, 3.6, 0, 0, 'vip'),
    points: [point('stage', 'stage', 'Main stage', 0, 11.5, 4, 'stage'), point('bar', 'bar', 'Bar', -16, -14, 2.5), point('door', 'door', 'Gate', 0, -19, 2)],
  }),
  makeLayout({
    venueId: 'cinema-hall', width: 22, depth: 26, tier: 'medium', capacity: { default: 25, max: 60 }, theme: 'indoor',
    colliders: [box(0, 11.8, 14, 0.4)],
    spawns: spawnRing(0, -10, 3, 6),
    seats: [...seatRow('a', 8, -7, -4, 2, 0, 0, 'seating'), ...seatRow('b', 8, -7, -1.5, 2, 0, 0, 'seating'), ...seatRow('c', 8, -7, 1, 2, 0, 0, 'seating')],
    points: [point('screen', 'screen', 'Screen', 0, 10.5, 3, 'screen'), point('door', 'door', 'Entrance', 0, -12, 1.6), point('snacks', 'shop', 'Snack bar', 8, -9, 1.8)],
  }),
  makeLayout({
    venueId: 'nightclub', width: 28, depth: 28, tier: 'medium', capacity: { default: 30, max: 80 }, theme: 'stage',
    colliders: [box(0, 11, 8, 3), box(-11, -2, 2, 8), box(11, -2, 2, 8)],
    spawns: spawnRing(0, -10, 4, 8),
    seats: [...seatRow('l', 4, -11, -8, 0, 2.2, Math.PI / 2, 'lounge'), ...seatRow('r', 4, 11, -8, 0, 2.2, -Math.PI / 2, 'lounge')],
    points: [point('dj', 'stage', 'DJ booth', 0, 9, 2.5, 'stage'), point('bar', 'bar', 'Bar', 0, -13, 2.2, 'bar'), point('door', 'door', 'Entrance', 12, -13, 1.6)],
  }),
  makeLayout({
    venueId: 'cafe', width: 14, depth: 14, tier: 'small', capacity: { default: 12, max: 24 }, theme: 'indoor',
    colliders: [box(0, 5.5, 8, 1.2), box(-3, 0, 1.2, 1.2), box(3, 0, 1.2, 1.2), box(-3, -3.5, 1.2, 1.2), box(3, -3.5, 1.2, 1.2)],
    spawns: spawnRing(0, -4.5, 1.8, 4),
    seats: [...seatRow('t', 4, -4.4, 0, 1.6, 0, 0, 'tables'), ...seatRow('u', 4, -4.4, -3.5, 1.6, 0, 0, 'tables'), ...seatRow('c', 4, -2.4, 4, 1.6, 0, Math.PI, 'counter')],
    points: [point('counter', 'bar', 'Counter', 0, 4, 2, 'counter'), point('door', 'door', 'Entrance', 0, -6.5, 1.6), point('games', 'game', 'Game table', 5, 3, 1.6, 'tables')],
  }),
  makeLayout({
    venueId: 'restaurant', width: 18, depth: 18, tier: 'small', capacity: { default: 16, max: 32 }, theme: 'indoor',
    colliders: [box(-4, 2, 2, 2), box(4, 2, 2, 2), box(-4, -3, 2, 2), box(4, -3, 2, 2), box(0, 7, 6, 1.2)],
    spawns: spawnRing(0, -6.5, 2, 5),
    seats: [...seatRow('a', 2, -4.9, 2, 1.8, 0, Math.PI / 2, 'tables'), ...seatRow('b', 2, 3.1, 2, 1.8, 0, Math.PI / 2, 'tables'), ...seatRow('c', 2, -4.9, -3, 1.8, 0, Math.PI / 2, 'tables'), ...seatRow('d', 2, 3.1, -3, 1.8, 0, Math.PI / 2, 'tables')],
    points: [point('host', 'info', 'Host stand', 0, -7.5, 1.4), point('kitchen', 'bar', 'Kitchen pass', 0, 6, 2), point('games', 'game', 'Game table', 6.5, -6.5, 1.6)],
  }),
  makeLayout({
    venueId: 'park', width: 50, depth: 50, tier: 'large', capacity: { default: 40, max: 100 }, theme: 'outdoor', walls: false,
    colliders: [box(-10, 8, 8, 8), box(14, -12, 5, 5)],
    spawns: spawnRing(0, 0, 4, 10),
    seats: [...seatRow('b', 4, 6, 12, 2, 0, 0, 'pavilion'), ...seatRow('n', 4, -18, -10, 0, 2, Math.PI / 2, 'lawn')],
    points: [point('pond', 'info', 'Pond', -10, 8, 6, 'pond'), point('pavilion', 'bench', 'Pavilion', 9, 12, 4, 'pavilion'), point('gate', 'door', 'Park gate', 0, -23, 2), point('games', 'game', 'Game table', 10, -2, 2.5, 'lawn')],
  }),
  makeLayout({
    venueId: 'stadium', width: 60, depth: 44, tier: 'large', capacity: { default: 50, max: 100 }, theme: 'outdoor',
    colliders: [box(0, 0, 8, 8)],
    spawns: spawnRing(0, -14, 8, 10),
    seats: [...seatRow('s', 10, -18, 17, 4, 0, Math.PI, 'stands'), ...seatRow('t', 10, -18, -17, 4, 0, 0, 'stands')],
    points: [point('pitch', 'game', 'Centre circle', 0, 0, 5, 'field'), point('gate', 'door', 'Main gate', 0, -20, 2)],
  }),
  makeLayout({
    venueId: 'game-arcade', width: 24, depth: 20, tier: 'medium', capacity: { default: 20, max: 50 }, theme: 'indoor',
    colliders: [box(-6, 4, 6, 1.2), box(6, 4, 6, 1.2), box(-6, -2, 6, 1.2), box(6, -2, 6, 1.2)],
    spawns: spawnRing(0, -7, 3, 6),
    seats: seatRow('l', 4, -8, 8, 3, 0, Math.PI, 'lounge'),
    points: [point('cab1', 'game', 'Racing cabinet', -6, 2.2, 1.6, 'cabinets'), point('cab2', 'game', 'Fighting cabinet', 6, 2.2, 1.6, 'cabinets'), point('prize', 'shop', 'Prize counter', 0, 8.5, 2), point('arena', 'stage', 'Tournament floor', 0, 0, 2.5, 'tournament')],
  }),
  makeLayout({
    venueId: 'shopping-mall', width: 44, depth: 30, tier: 'large', capacity: { default: 30, max: 100 }, theme: 'indoor',
    colliders: [box(-14, 10, 8, 4), box(0, 10, 8, 4), box(14, 10, 8, 4), box(-14, -10, 8, 4), box(14, -10, 8, 4), box(0, 0, 3, 3)],
    spawns: spawnRing(0, -4, 5, 8),
    seats: seatRow('b', 5, -8, -3, 4, 0, 0, 'benches'),
    points: [point('shop1', 'shop', 'Clothing store', -14, 7, 2), point('shop2', 'shop', 'Electronics', 14, 7, 2), point('fountain', 'info', 'Fountain', 0, 0, 3), point('door', 'door', 'Entrance', 0, -14, 2)],
  }),
  makeLayout({
    venueId: 'beach', width: 50, depth: 36, tier: 'large', capacity: { default: 30, max: 80 }, theme: 'water', walls: false,
    colliders: [box(0, 14, 50, 8), box(-16, -8, 5, 3)],
    spawns: spawnRing(0, -6, 6, 8),
    seats: seatRow('t', 5, -12, -2, 5, 0, 0, 'sand'),
    points: [point('bar', 'bar', 'Beach bar', -16, -8, 3, 'beach-bar'), point('shore', 'info', 'Shoreline', 0, 9.5, 4, 'shore'), point('volley', 'game', 'Volleyball net', 14, -4, 3)],
  }),
  makeLayout({
    venueId: 'hotel-lobby', width: 26, depth: 22, tier: 'medium', capacity: { default: 20, max: 50 }, theme: 'indoor',
    colliders: [box(0, 8, 8, 1.5), box(-8, -2, 4, 4), box(8, -2, 4, 4)],
    spawns: spawnRing(0, -7, 3, 6),
    seats: [...seatRow('l', 3, -8, -5, 2, 0, 0, 'lounge'), ...seatRow('m', 3, 6, -5, 2, 0, 0, 'lounge')],
    points: [point('desk', 'info', 'Reception', 0, 6.5, 2.2, 'lobby'), point('lift', 'door', 'Lift to rooftop', 11, 8, 1.8, 'rooftop'), point('door', 'door', 'Entrance', 0, -10, 1.6), point('games', 'game', 'Game table', -8, 5, 2, 'lobby')],
  }),
  makeLayout({
    venueId: 'home', width: 12, depth: 10, tier: 'small', capacity: { default: 8, max: 15 }, theme: 'indoor',
    colliders: [box(-3, 2, 4, 1.4), box(3.5, -3, 3, 1.2), box(0, -0.5, 0.01, 0.01)].filter((c) => c.maxX - c.minX > 0.1),
    spawns: spawnRing(0, -1, 1.5, 4),
    seats: [...seatRow('s', 3, -4, 3.2, 1.4, 0, Math.PI, 'living-room'), ...seatRow('k', 2, 3, -1.6, 1, 0, 0, 'kitchen')],
    points: [point('tv', 'screen', 'TV', -3, 4.4, 1.8, 'living-room'), point('door', 'door', 'Front door', 0, -4.3, 1.4), point('balcony', 'door', 'Balcony', 5, 4, 1.4, 'balcony'), point('games', 'game', 'Game table', 2, 1, 1.4, 'living-room')],
  }),
  makeLayout({
    venueId: 'festival', width: 56, depth: 44, tier: 'large', capacity: { default: 50, max: 100 }, theme: 'outdoor', walls: false,
    colliders: [box(0, 17, 18, 6), box(-22, -10, 6, 4), box(-14, -14, 6, 4), box(22, -10, 6, 4)],
    spawns: spawnRing(0, -4, 8, 10),
    seats: seatRow('l', 6, -20, 4, 0, 2.4, 0, 'chill-lawn'),
    points: [point('stage', 'stage', 'Main stage', 0, 13, 4, 'main-stage'), point('food', 'shop', 'Food trucks', -18, -10, 3, 'food-trucks'), point('gate', 'door', 'Gate', 0, -20, 2)],
  }),
];

export { box, makeLayout, point, seatRow, spawnRing } from './builder.ts';
