import type { Seat } from '../types.ts';

import { across, facing, ring } from './builder.ts';

/**
 * Seats of the café (14 m by 14 m, entrance at -z, the marble bar at +z). The furniture itself is built around them in tools/venues/scenes/cafe.py;
 * its solid boxes come back through `solids.ts`.
 */
export const CAFE_TABLES: ReadonlyArray<readonly [string, number, number]> = [['c', -1.4, -1.1], ['d', 1.6, -1.1], ['a', -4.4, 0.6], ['b', -4.4, -2.6]];

export function cafeSeats(): Seat[] {
  const west = -Math.PI / 2;
  return [
    ...CAFE_TABLES.flatMap(([id, x, z]) => facing(id, x, z, 0.78, 'tables')),
    ...across('stool', [-2.4, -0.8, 0.8, 2.4], 4.2, 0, 'counter'),
    { id: 'sofa-1', x: 6.2, z: -3.5, rot: west, zoneId: 'lounge' },
    { id: 'sofa-2', x: 6.2, z: -2.5, rot: west, zoneId: 'lounge' },
    { id: 'arm-1', x: 4.7, z: -4.6, rot: 0, zoneId: 'lounge' },
    { id: 'arm-2', x: 4.7, z: -1.4, rot: Math.PI, zoneId: 'lounge' },
    ...facing('game', 5.0, 3.0, 0.8, 'tables'),
    // the long shared table in the middle, the high window bar at the shop front and the bench by the canal
    ...ring('shared', 0, 1.75, [[-0.8, 0.82], [0, 0.82], [0.8, 0.82], [-0.8, -0.82], [0, -0.82], [0.8, -0.82]], 'tables'),
    ...across('window', [2.75, 3.65, 4.55, 5.45], -6.02, Math.PI, 'window'),
    { id: 'bench-1', x: -6.42, z: 3.6, rot: Math.PI / 2, zoneId: 'window' },
    { id: 'bench-2', x: -6.42, z: 4.9, rot: Math.PI / 2, zoneId: 'window' },
    { id: 'bench-3', x: -4.75, z: 3.6, rot: west, zoneId: 'window' },
    { id: 'bench-4', x: -4.75, z: 4.9, rot: west, zoneId: 'window' },
  ];
}
