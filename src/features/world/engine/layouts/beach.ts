import type { RaisedArea, Seat } from '../types.ts';

import { ring } from './builder.ts';

/**
 * Seats and raised places of the beach (50 m by 36 m): the boardwalk with the huts at -z, the sand with loungers in the middle, the sea at +z with a pier that can be walked,
 * the bar in the south-west, the volleyball court in the east and the fire pit in the north-east. The scenery is tools/venues/scenes/beach.py.
 */
export const BEACH_SEA_MIN_Z = 11;
export const BEACH_PIER = { minX: -1.5, maxX: 1.5, minZ: 9.6, maxZ: 17.9, height: 0.42 } as const;
export const BEACH_WALK = { minZ: -14.6, maxZ: -11.4, height: 0.16 } as const;
export const BEACH_BAR = { x: -17, z: -6.4 } as const;
export const BEACH_NET = { x: 14.5, z: -4.6 } as const;
export const BEACH_FIRE = { x: 9.5, z: 5.0 } as const;
/** Pairs of loungers under one umbrella (x of the umbrella). */
export const BEACH_UMBRELLAS: readonly number[] = [-9.5, -4.9, 4.4];

export const BEACH_RAISED: readonly RaisedArea[] = [
  { rect: { minX: BEACH_PIER.minX, maxX: BEACH_PIER.maxX, minZ: BEACH_PIER.minZ, maxZ: BEACH_PIER.maxZ }, height: BEACH_PIER.height, ramp: 1.5 },
  { rect: { minX: -25, maxX: 25, minZ: BEACH_WALK.minZ, maxZ: BEACH_WALK.maxZ }, height: BEACH_WALK.height, ramp: 0.4 },
  { rect: { minX: -25, maxX: 25, minZ: BEACH_WALK.minZ, maxZ: BEACH_WALK.maxZ }, height: BEACH_WALK.height, ramp: 0.4, fromBack: true },
];

export function beachSeats(): Seat[] {
  const seats: Seat[] = BEACH_UMBRELLAS.flatMap((x, i): Seat[] => [
    { id: `t${i * 2 + 1}`, x: x - 0.95, z: 2.2, rot: 0, zoneId: 'sand' },
    { id: `t${i * 2 + 2}`, x: x + 0.95, z: 2.2, rot: 0, zoneId: 'sand' },
  ]);
  // the bar's stools (east and north side), the cabanas, the fire pit, the swing bench on the pier's head, the boardwalk benches
  [-7.4, -6.4, -5.4].forEach((z, i) => seats.push({ id: `k${i + 1}`, x: -13.6, z, rot: -Math.PI / 2, zoneId: 'beach-bar' }));
  [-18, -17, -16].forEach((x, i) => seats.push({ id: `k${i + 4}`, x, z: -3.0, rot: Math.PI, zoneId: 'beach-bar' }));
  [-18.6, -14.2].forEach((x, i) => seats.push({ id: `c${i * 2 + 1}`, x: x - 0.45, z: 3.6, rot: 0, zoneId: 'cabana' }, { id: `c${i * 2 + 2}`, x: x + 0.45, z: 3.6, rot: 0, zoneId: 'cabana' }));
  seats.push(...ring('f', BEACH_FIRE.x, BEACH_FIRE.z, [[0, -1.9], [1.9, 0], [0, 1.9], [-1.9, 0]], 'fire', true));
  seats.push({ id: 'p1', x: -0.35, z: 17.2, rot: 0, zoneId: 'pier' }, { id: 'p2', x: 0.35, z: 17.2, rot: 0, zoneId: 'pier' });
  [-10.5, 4.5].forEach((x, i) => seats.push({ id: `w${i * 2 + 1}`, x: x - 0.35, z: -13.9, rot: 0, zoneId: 'boardwalk' }, { id: `w${i * 2 + 2}`, x: x + 0.35, z: -13.9, rot: 0, zoneId: 'boardwalk' }));
  return seats;
}
