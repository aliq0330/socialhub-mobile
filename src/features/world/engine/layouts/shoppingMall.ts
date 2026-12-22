import type { RaisedArea, Seat } from '../types.ts';

import { ring } from './builder.ts';

/**
 * Seats and floors of the shopping mall (44 m by 30 m): the entrance at -z, the fountain, shops along both sides, and two escalators that people really ride up to the
 * food floor (4.2 m up, over the shops at +z). The galleries of the other floors are scenery. The building is tools/venues/scenes/shopping_mall.py.
 */
export const MALL_FLOOR = 4.2;
/** The food floor begins here. */
export const MALL_EDGE = 7;
/** Two lanes side by side, from z = -1 up to the edge. */
export const MALL_ESCALATOR = { half: 1.55, bottom: -1 } as const;
export const MALL_FOUNTAIN = { x: 0, z: -7 } as const;
export const MALL_TABLES: ReadonlyArray<readonly [number, number]> = [[-15.5, 10.4], [-10.8, 9.6], [-6.2, 10.6], [6.2, 10.6], [10.8, 9.6], [15.5, 10.4]];

export const MALL_RAISED: readonly RaisedArea[] = [
  { rect: { minX: -MALL_ESCALATOR.half, maxX: MALL_ESCALATOR.half, minZ: MALL_EDGE, maxZ: 15 }, height: MALL_FLOOR, ramp: MALL_EDGE - MALL_ESCALATOR.bottom },
  { rect: { minX: -22, maxX: 22, minZ: MALL_EDGE + 0.02, maxZ: 15 }, height: MALL_FLOOR, ramp: 0.02 },
];

export function mallSeats(): Seat[] {
  const seats: Seat[] = [];
  // benches round the planted islands of the ground floor
  [-1, 1].forEach((s, k) => {
    [[-10.4, 1], [-3.2, 2]].forEach(([z, n]) => {
      seats.push({ id: `b${k * 4 + n! * 2 - 1}`, x: s * 6.2, z: z! - 0.4, rot: (-s * Math.PI) / 2, zoneId: 'benches' }, { id: `b${k * 4 + n! * 2}`, x: s * 6.2, z: z! + 0.4, rot: (-s * Math.PI) / 2, zoneId: 'benches' });
    });
  });
  MALL_TABLES.forEach(([x, z], t) => seats.push(...ring(`f${t + 1}`, x, z, [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]], 'food-court', true)));
  // the lounge by the west shops
  seats.push({ id: 'l1', x: -11.6, z: 2.9, rot: 0, zoneId: 'lounge' }, { id: 'l2', x: -10.6, z: 2.9, rot: 0, zoneId: 'lounge' }, { id: 'l3', x: -11.6, z: 5.5, rot: Math.PI, zoneId: 'lounge' }, { id: 'l4', x: -10.6, z: 5.5, rot: Math.PI, zoneId: 'lounge' });
  return seats;
}
