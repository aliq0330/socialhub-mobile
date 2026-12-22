import type { RaisedArea, Seat } from '../types.ts';

import { ring } from './builder.ts';

/**
 * Seats and the stage of the festival ground (56 m by 44 m): the gate at -z, the food trucks and the picnic tables in the south-west, the fire circle in the west, the market
 * stalls in the south-east, the big wheel in the east and the main stage at +z. The scenery is tools/venues/scenes/festival.py.
 */
export const FESTIVAL_STAGE = { minX: -8.5, maxX: 8.5, minZ: 14.6, maxZ: 21.8, height: 1.2, side: 3.4 } as const;
export const FESTIVAL_FOH = { x: 0, z: 3.6 } as const;
export const FESTIVAL_FIRE = { x: -18.5, z: 6 } as const;
export const FESTIVAL_TABLES: ReadonlyArray<readonly [number, number]> = [[-19, -7.4], [-14.4, -8.2], [-9.8, -7.4]];

export const FESTIVAL_RAISED: readonly RaisedArea[] = [
  { rect: { minX: FESTIVAL_STAGE.minX, maxX: FESTIVAL_STAGE.maxX, minZ: FESTIVAL_STAGE.minZ, maxZ: FESTIVAL_STAGE.maxZ }, height: FESTIVAL_STAGE.height, ramp: 0.02, sideRamp: FESTIVAL_STAGE.side },
];

export function festivalSeats(): Seat[] {
  const seats: Seat[] = FESTIVAL_TABLES.flatMap(([x, z], i) => ring(`f${i + 1}`, x, z, [[-0.7, -0.88], [0.7, -0.88], [-0.7, 0.88], [0.7, 0.88]], 'food-trucks'));
  // straw bales round the fire, beanbags on the lawn before the stage
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    seats.push({ id: `l${i + 1}`, x: FESTIVAL_FIRE.x + Math.sin(a) * 2.7, z: FESTIVAL_FIRE.z + Math.cos(a) * 2.7, rot: a + Math.PI, zoneId: 'chill-lawn' });
  }
  [[-9.2, 2.2], [-7.4, 0.9], [-9.8, -0.6], [7.6, 1.2], [9.4, 2.4], [9.9, -0.4]].forEach(([x, z], i) => seats.push({ id: `g${i + 1}`, x: x!, z: z!, rot: Math.atan2(-x!, 18 - z!), zoneId: 'main-stage' }));
  return seats;
}
