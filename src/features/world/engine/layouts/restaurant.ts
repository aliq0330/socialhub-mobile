import type { Seat } from '../types.ts';

import { ring, seatRow } from './builder.ts';

/**
 * Seats of the restaurant (22 m by 20 m): the doors at -z, the open kitchen at +z, booths by the big windows on the west side, round tables in the middle,
 * a private dining room in the north-east and the card table before the wine wall in the south-east. The building is tools/venues/scenes/restaurant.py.
 */

/** Round tables in the middle (id prefix, centre). */
export const RESTAURANT_TABLES: ReadonlyArray<readonly [string, number, number]> = [['a', -4.7, -4.4], ['b', -4.7, -0.4], ['c', -3.6, 3.4], ['d', 2.7, -2.4], ['e', 2.7, 2.0]];
/** Tables of the window booths (centre z); each has two benches for two. */
export const RESTAURANT_BOOTHS: readonly number[] = [-6.6, -3.4, -0.2, 3.0];
export const RESTAURANT_GAME_TABLE = { x: 7.6, z: -5.6 } as const;
export const RESTAURANT_LONG_TABLE = { x: 8.4, z: 4.8 } as const;

export function restaurantSeats(): Seat[] {
  const r = 0.98;
  const long = RESTAURANT_LONG_TABLE;
  return [
    ...RESTAURANT_TABLES.flatMap(([id, x, z]) => ring(id, x, z, [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]], 'tables', true)),
    ...RESTAURANT_BOOTHS.flatMap((z, i): Seat[] => [
      { id: `booth-${i + 1}-1`, x: -10.15, z: z - 0.86, rot: 0, zoneId: 'window' },
      { id: `booth-${i + 1}-2`, x: -9.4, z: z - 0.86, rot: 0, zoneId: 'window' },
      { id: `booth-${i + 1}-3`, x: -10.15, z: z + 0.86, rot: Math.PI, zoneId: 'window' },
      { id: `booth-${i + 1}-4`, x: -9.4, z: z + 0.86, rot: Math.PI, zoneId: 'window' },
    ]),
    ...seatRow('p-w', 4, long.x - r, long.z - 1.5, 0, 1, Math.PI / 2, 'private-dining'),
    ...seatRow('p-e', 4, long.x + r, long.z - 1.5, 0, 1, -Math.PI / 2, 'private-dining'),
    ...ring('game', RESTAURANT_GAME_TABLE.x, RESTAURANT_GAME_TABLE.z, [[0, -0.85], [-0.85, 0], [0.85, 0], [0, 0.85]], 'games', true),
    ...seatRow('bar-', 5, -2.8, 6.0, 1.4, 0, 0, 'kitchen-bar'),
  ];
}
