import type { Seat } from '../types.ts';

import { ring } from './builder.ts';

/**
 * Seats of the home (14 m by 12 m): the front door at -z, the living room in the north-west, the kitchen with its island in the north-east, the dining table
 * by the balcony door in the south-east and the games corner in the south-west. The building is tools/venues/scenes/home.py.
 */
export const HOME_DINING = { x: 4.2, z: -2.6 } as const;
export const HOME_GAMES = { x: -4.4, z: -3.3 } as const;

export function homeSeats(): Seat[] {
  const d = HOME_DINING;
  return [
    { id: 's1', x: -4.35, z: 1.5, rot: 0, zoneId: 'living-room' },
    { id: 's2', x: -3.4, z: 1.5, rot: 0, zoneId: 'living-room' },
    { id: 's3', x: -2.45, z: 1.5, rot: 0, zoneId: 'living-room' },
    { id: 'a1', x: -0.95, z: 3.1, rot: -Math.PI / 2 + 0.25, zoneId: 'living-room' },
    { id: 'a2', x: -5.9, z: 3.0, rot: Math.PI / 2 - 0.2, zoneId: 'living-room' },
    { id: 'k1', x: 3.1, z: 1.95, rot: 0, zoneId: 'kitchen' },
    { id: 'k2', x: 4.0, z: 1.95, rot: 0, zoneId: 'kitchen' },
    { id: 'k3', x: 4.9, z: 1.95, rot: 0, zoneId: 'kitchen' },
    { id: 'd1', x: d.x - 0.5, z: d.z + 0.84, rot: Math.PI, zoneId: 'dining' },
    { id: 'd2', x: d.x + 0.5, z: d.z + 0.84, rot: Math.PI, zoneId: 'dining' },
    { id: 'd3', x: d.x - 0.5, z: d.z - 0.84, rot: 0, zoneId: 'dining' },
    { id: 'd4', x: d.x + 0.5, z: d.z - 0.84, rot: 0, zoneId: 'dining' },
    { id: 'd5', x: d.x - 1.22, z: d.z, rot: Math.PI / 2, zoneId: 'dining' },
    { id: 'd6', x: d.x + 1.22, z: d.z, rot: -Math.PI / 2, zoneId: 'dining' },
    ...ring('game', HOME_GAMES.x, HOME_GAMES.z, [[0, -0.9], [0.9, 0], [0, 0.9], [-0.9, 0]], 'games', true),
  ];
}
