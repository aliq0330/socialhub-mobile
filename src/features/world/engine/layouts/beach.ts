import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the beach that the walking engine needs: its solid pieces, the pier and its eight seats.
 * The 3D decoration (`rendering/three/decor/beach.ts`) is drawn around exactly these numbers.
 * The beach is 50 m by 36 m: the sea along the north edge (z 10.5 and beyond, solid) with a 2.4 m pier into it, wet sand and foam at the water line,
 * five sun loungers facing the sea, the beach bar with three stools in the west, a volleyball court with a net in the east, a lifeguard tower, a beached rowing boat,
 * three beach huts on the boardwalk along the south edge and a rock pile in the north-east corner.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const BEACH_SEA_MIN_Z = 10.5;
export const BEACH_PIER = { minX: -1.2, maxX: 1.2, minZ: BEACH_SEA_MIN_Z, maxZ: 17.9, height: 0.14 } as const;
export const BEACH_PLATFORMS: readonly RaisedArea[] = [{ rect: { minX: BEACH_PIER.minX, maxX: BEACH_PIER.maxX, minZ: BEACH_PIER.minZ, maxZ: BEACH_PIER.maxZ }, height: BEACH_PIER.height, ramp: 0.5 }];
export const BEACH_BAR = { x: -18, z: -12.4, w: 6, d: 3 } as const;
export const BEACH_NET = { x: 14, z: -4, len: 9.5 } as const;
export const BEACH_TOWER = { x: 21, z: 5 } as const;
export const BEACH_HUTS: readonly number[] = [-7, 0, 7];
export const BEACH_LOUNGERS: readonly number[] = [-12, -7, -2, 3, 8];

export const BEACH_COLLIDERS: readonly Rect[] = [
  rect(-13.05, 14.2, 23.7, 7.4), // the sea either side of the pier (it stops 0.1 m short of the boundary: a collider touching the boundary would be drawn as an outer wall)
  rect(13.05, 14.2, 23.7, 7.4),
  rect(BEACH_BAR.x, BEACH_BAR.z, BEACH_BAR.w, BEACH_BAR.d),
  rect(BEACH_NET.x, BEACH_NET.z, 0.3, BEACH_NET.len), // the volleyball net
  rect(BEACH_TOWER.x, BEACH_TOWER.z, 1.6, 1.6), // the lifeguard tower
  rect(-6, 6.5, 3.6, 1.4), // the beached rowing boat
  ...BEACH_HUTS.map((x) => rect(x, -16.6, 3, 2)), // the beach huts
  rect(22.6, 9, 3, 3), // the rock pile
  rect(-21, 7, 0.6, 0.6), // two palm trunks
  rect(19, -13, 0.6, 0.6),
];

/** Sun loungers `t1`–`t5` facing the sea, bar stools `k1`–`k3` facing the bar. */
export function beachSeats(): Seat[] {
  const seats: Seat[] = BEACH_LOUNGERS.map((x, i) => ({ id: `t${i + 1}`, x, z: -2, rot: 0, zoneId: 'sand' }));
  [-19.6, -18, -16.4].forEach((x, i) => seats.push({ id: `k${i + 1}`, x, z: -9.9, rot: Math.PI, zoneId: 'beach-bar' }));
  return seats;
}
