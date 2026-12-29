import { makeLayout, point, seatRow, spawnRows } from '../layouts/builder.ts';

/** An open field for the tests of movement and sync: wide enough to run on, a row of seats, nothing in the way. No venue of the app. */
export const FIELD = makeLayout({
  venueId: 'field', width: 50, depth: 50, tier: 'large', capacity: { default: 40, max: 100 }, theme: 'outdoor', walls: false,
  colliders: [],
  spawns: spawnRows(0, -13.6, 5, 2, 0, 1.1),
  seats: seatRow('bench', 6, -4, -8, 1.6, 0, 0),
  points: [point('gate', 'door', 'Park gate', 0, -22.4, 2), point('games', 'game', 'Game table', 9, 0, 2)],
});
