import type { RaisedArea, Seat } from '../types.ts';

import { ring } from './builder.ts';

/**
 * Seats and raised places of the park (50 m by 50 m): the gate and a blossom avenue at -z, the fountain square in the middle, the pond with its stream and bridge in the
 * north-west, the pavilion in the north-east, the playground in the south-east and the picnic lawn in the west. The scenery is tools/venues/scenes/park.py.
 */
export const PARK_FOUNTAIN = { x: 0, z: 1 } as const;
export const PARK_PAVILION = { x: 13, z: 12 } as const;
export const PARK_CHESS = { x: 11, z: -1.6 } as const;
export const PARK_PICNIC: ReadonlyArray<readonly [string, number, number]> = [['n', -16.5, -5], ['m', -12, -9.5]];
/** The bridge over the stream: people walk over it along x. */
export const PARK_BRIDGE = { x: -14, z: 19.4, half: 0.7, side: 2.1, width: 2.4, height: 0.5 } as const;

export const PARK_RAISED: readonly RaisedArea[] = [
  { rect: { minX: PARK_BRIDGE.x - PARK_BRIDGE.half, maxX: PARK_BRIDGE.x + PARK_BRIDGE.half, minZ: PARK_BRIDGE.z - 1.2, maxZ: PARK_BRIDGE.z + 1.2 }, height: PARK_BRIDGE.height, ramp: 0.02, sideRamp: PARK_BRIDGE.side },
  { rect: { minX: PARK_PAVILION.x - 2.9, maxX: PARK_PAVILION.x + 2.9, minZ: PARK_PAVILION.z - 2.9, maxZ: PARK_PAVILION.z + 2.9 }, height: 0.16, ramp: 0.35, sideRamp: 0.35 },
];

export function parkSeats(): Seat[] {
  const g = PARK_PAVILION;
  const seats: Seat[] = [];
  // benches around the fountain square, two places each
  for (const [k, deg] of [45, 90, 135, 225, 270, 315].entries()) {
    const a = (deg * Math.PI) / 180;
    for (const s of [-1, 1]) {
      seats.push({ id: `q${k + 1}-${s < 0 ? 1 : 2}`, x: PARK_FOUNTAIN.x + Math.sin(a) * 6.1 + Math.cos(a) * 0.36 * s, z: PARK_FOUNTAIN.z + Math.cos(a) * 6.1 - Math.sin(a) * 0.36 * s, rot: a + Math.PI, zoneId: 'square' });
    }
  }
  seats.push(...ring('b', g.x, g.z, [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]], 'pavilion', true));
  for (const [id, x, z] of PARK_PICNIC) seats.push(...ring(id, x, z, [[-0.7, -0.88], [0.7, -0.88], [-0.7, 0.88], [0.7, 0.88]], 'lawn'));
  // by the water
  seats.push({ id: 'w1', x: -12.9, z: 4.1, rot: 0, zoneId: 'pond' }, { id: 'w2', x: -12.2, z: 4.1, rot: 0, zoneId: 'pond' }, { id: 'w3', x: -16.9, z: 4.4, rot: 0.2, zoneId: 'pond' }, { id: 'w4', x: -16.2, z: 4.26, rot: 0.2, zoneId: 'pond' });
  seats.push(...ring('game', PARK_CHESS.x, PARK_CHESS.z, [[0, -0.92], [-0.92, 0], [0.92, 0], [0, 0.92]], 'lawn', true));
  // parents by the playground
  seats.push({ id: 'y1', x: 11.1, z: -13.9, rot: Math.PI / 2, zoneId: 'playground' }, { id: 'y2', x: 11.1, z: -13.2, rot: Math.PI / 2, zoneId: 'playground' });
  return seats;
}
