import type { RaisedArea, Seat } from '../types.ts';

import { seatRow } from './builder.ts';

/**
 * Seats of the nightclub (28 m by 28 m): the DJ and the light wall at +z, the dance floor in the middle, a long bar along the east wall, raised VIP booths
 * along the west wall, sofas by the entrance (-z). The building is tools/venues/scenes/nightclub.py.
 */

/** The VIP deck along the west wall: 0.36 m, entered over its east edge. */
export const CLUB_VIP: RaisedArea = { rect: { minX: -14, maxX: -8.6, minZ: -7, maxZ: 7 }, height: 0.36, ramp: 0.8 };

/** Middles of the three U-shaped booths on the deck. */
export const CLUB_BOOTHS: readonly number[] = [-4.7, 0, 4.7];

export function clubSeats(): Seat[] {
  return [
    ...CLUB_BOOTHS.flatMap((z, i): Seat[] => [
      { id: `vip-${i + 1}-1`, x: -13.35, z: z - 0.75, rot: Math.PI / 2, zoneId: 'vip' },
      { id: `vip-${i + 1}-2`, x: -13.35, z: z + 0.75, rot: Math.PI / 2, zoneId: 'vip' },
      { id: `vip-${i + 1}-3`, x: -11.6, z: z - 1.55, rot: 0, zoneId: 'vip' },
      { id: `vip-${i + 1}-4`, x: -11.6, z: z + 1.55, rot: Math.PI, zoneId: 'vip' },
    ]),
    // stools at the bar
    ...seatRow('bar-', 8, 9.25, -5.6, 0, 1.25, Math.PI / 2, 'bar'),
    // two sofas facing each other left of the doors, two right of them
    { id: 'l1', x: -9.35, z: -12.55, rot: 0, zoneId: 'lounge' },
    { id: 'l2', x: -8.45, z: -12.55, rot: 0, zoneId: 'lounge' },
    { id: 'l3', x: -9.35, z: -9.45, rot: Math.PI, zoneId: 'lounge' },
    { id: 'l4', x: -8.45, z: -9.45, rot: Math.PI, zoneId: 'lounge' },
    { id: 'r1', x: 8.45, z: -12.55, rot: 0, zoneId: 'lounge' },
    { id: 'r2', x: 9.35, z: -12.55, rot: 0, zoneId: 'lounge' },
    { id: 'r3', x: 8.45, z: -9.45, rot: Math.PI, zoneId: 'lounge' },
    { id: 'r4', x: 9.35, z: -9.45, rot: Math.PI, zoneId: 'lounge' },
  ];
}
