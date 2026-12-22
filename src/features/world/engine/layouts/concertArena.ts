import type { RaisedArea, Seat } from '../types.ts';

import { seatRow } from './builder.ts';

/**
 * Seats and raised floors of the concert arena (40 m by 40 m): the stage at +z with a ramp on both sides, stands along the west and east walls, the VIP lounge
 * left and right of the gate (-z), the bar in the south-west and the merch stand in the south-east corner. The building is tools/venues/scenes/concert_arena.py.
 */

/** The stage: 1.1 m high. Its front is closed; people walk up the ramps at its two ends. */
export const CONCERT_STAGE: RaisedArea = { rect: { minX: -9, maxX: 9, minZ: 12, maxZ: 19.4 }, height: 1.1, ramp: 0.05, sideRamp: 3.2 };

/** Three steps of seats on each side: the inner edge of step k is at x = 14.2 + 1.5 k. */
export const CONCERT_STANDS: readonly RaisedArea[] = [-1, 1].flatMap((s) => [0, 1, 2].map((k): RaisedArea => ({
  rect: { minX: s < 0 ? -20 : 14.2 + 1.5 * k, maxX: s < 0 ? -14.2 - 1.5 * k : 20, minZ: -9, maxZ: 7.5 },
  height: 0.4 * (k + 1),
  ramp: 0.5,
  sideRamp: 0.45,
})));

export const CONCERT_RAISED: readonly RaisedArea[] = [CONCERT_STAGE, ...CONCERT_STANDS];

export function concertSeats(): Seat[] {
  const seats: Seat[] = [];
  for (const [side, s] of [['w', -1], ['e', 1]] as const) {
    for (let k = 0; k < 3; k += 1) {
      seats.push(...seatRow(`${side}${k + 1}-`, 10, s * (15.15 + 1.5 * k), -8.2, 0, 1.55, (-s * Math.PI) / 2, 'stands'));
    }
  }
  // the VIP lounge left and right of the gate: sofas that look at the stage
  [-11.6, -8.6, -5.6, 5.6, 8.6, 11.6].forEach((x, i) => {
    seats.push({ id: `v${i + 1}`, x: x - 0.45, z: -13.2, rot: 0, zoneId: 'vip' }, { id: `v${i + 1}b`, x: x + 0.45, z: -13.2, rot: 0, zoneId: 'vip' });
  });
  return seats;
}
