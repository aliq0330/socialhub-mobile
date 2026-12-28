import type { Seat } from '../types.ts';

import { across, facing, ring } from './builder.ts';

/**
 * Seats of the café (13 m by 13 m, entrance at -z, the bar at +z): four square okey tables with one chair on each side, three small tables for two by the
 * canal windows, the bar, a corner to talk in, a bench under the shop window and a corner to read in. The furniture itself is built around them in tools/venues/scenes/cafe.py; its solid boxes come back through
 * `solids.ts`. The tables are spots of the games: `src/features/places/engine/spots.ts` and `place_spots`.
 */
export const CAFE_OKEY: ReadonlyArray<readonly [string, number, number]> = [['okey-a', -2.3, -1.75], ['okey-b', 1.35, -1.95], ['okey-c', -1.75, 1.45], ['okey-d', 2.15, 1.3]];
export const CAFE_TAVLA: ReadonlyArray<readonly [string, number, number]> = [['a', -5.35, 0], ['b', -5.35, -3.9], ['c', -5.35, 3.9]];
/** The small round tables in front of the bench. */
const CAFE_BISTRO: readonly number[] = [-3.95, -2.75];

export function cafeSeats(): Seat[] {
  return [
    // one on each side: south, east, north, west
    ...CAFE_OKEY.flatMap(([id, x, z]) => ring(id, x, z, [[0, -0.8], [0.8, 0], [0, 0.8], [-0.8, 0]], 'tables')),
    ...CAFE_TAVLA.flatMap(([id, x, z]) => facing(id, x, z, 0.68, 'window')),
    ...across('stool', [-2.1, -0.75, 0.6, 1.95], 3.72, 0, 'counter'),
    { id: 'sofa-1', x: 5.62, z: -3.75, rot: -Math.PI / 2, zoneId: 'lounge' },
    { id: 'sofa-2', x: 5.62, z: -2.95, rot: -Math.PI / 2, zoneId: 'lounge' },
    { id: 'arm-1', x: 4.0, z: -4.85, rot: 0.35, zoneId: 'lounge' },
    { id: 'arm-2', x: 4.0, z: -1.85, rot: Math.PI - 0.35, zoneId: 'lounge' },
    // the bench under the shop window, a chair across each of its tables (the first one stands 12 cm aside: whoever gets up from the bench walks out past it)
    ...CAFE_BISTRO.flatMap((x, i): Seat[] => [{ id: `bench-${i + 1}`, x, z: -6.02, rot: 0, zoneId: 'bistro' }, { id: `bistro-${i + 1}`, x: x + (i === 0 ? 0.12 : 0), z: -4.72, rot: Math.PI, zoneId: 'bistro' }]),
    { id: 'nook-1', x: 5.45, z: 3.55, rot: 0, zoneId: 'nook' },
    { id: 'nook-2', x: 5.45, z: 5.35, rot: Math.PI, zoneId: 'nook' },
  ];
}
