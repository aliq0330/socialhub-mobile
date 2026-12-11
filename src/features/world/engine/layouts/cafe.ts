import type { Rect, Seat } from '../types.ts';

/**
 * The spatial data of the café that the walking engine needs: its solid furniture and its 18 seats.
 * The 3D decoration (`rendering/three/decor/cafe.ts`) is drawn around exactly these numbers.
 * The café is 14 m by 14 m: the entrance is at -z, the counter along the back wall at +z, the shopfront windows are on the west wall,
 * the brick wall and the lounge corner on the east.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

/** The four round window tables: centre x, centre z and the id prefix of their two chairs (one on each side). */
export const CAFE_TABLES: ReadonlyArray<readonly [string, number, number]> = [
  ['c', -1.4, -0.9],
  ['d', 1.6, -0.9],
  ['a', -4.4, 0.8],
  ['b', -4.4, -2.6],
];
export const CAFE_CHAIR_OFFSET = 0.78;
export const CAFE_STOOL_XS = [-2.4, -0.8, 0.8, 2.4];
export const CAFE_STOOL_Z = 4.2;
/** Counter along the back wall (centre z and the half-length), the lounge corner and the chess table. */
export const CAFE_COUNTER = { z: 5.5, halfLength: 4.1, depth: 1.4 } as const;
export const CAFE_SOFA = { x: 6.2, z: -3.0 } as const;
export const CAFE_ARMCHAIRS = [{ id: 'arm-1', x: 4.7, z: -4.6, rot: 0 }, { id: 'arm-2', x: 4.7, z: -1.4, rot: Math.PI }] as const;
export const CAFE_COFFEE_TABLE = { x: 4.7, z: -3.0 } as const;
export const CAFE_CHESS = { x: 5.0, z: 3.0 } as const;
/** Big floor plants (solid, so that nobody walks through a pot). */
export const CAFE_PLANTS: ReadonlyArray<readonly [number, number]> = [[-5.6, 6.5], [5.9, 6.5], [6.2, -6.2], [-6.3, -6.2], [6.2, 6.2], [-6.3, 3.0], [-2.5, -6.4], [2.8, -6.3]];

/** Solid furniture the layout must collide with (kept next to the decoration so the two cannot drift apart). */
export const CAFE_COLLIDERS: readonly Rect[] = [
  rect(0, CAFE_COUNTER.z, 2 * CAFE_COUNTER.halfLength, CAFE_COUNTER.depth),
  ...CAFE_TABLES.map(([, x, z]) => rect(x, z, 1.0, 1.0)),
  rect(CAFE_COFFEE_TABLE.x, CAFE_COFFEE_TABLE.z, 1.1, 0.7),
  rect(CAFE_CHESS.x, CAFE_CHESS.z, 0.9, 0.9),
  rect(6.65, -5.6, 0.5, 1.6), // the bookshelf on the brick wall
  ...CAFE_PLANTS.map(([x, z]) => rect(x, z, 0.6, 0.6)),
];

/** The 18 seats: eight chairs at the window tables, four counter stools, two on the sofa, two armchairs and two at the chess table. */
export function cafeSeats(): Seat[] {
  const seats: Seat[] = [];
  for (const [id, x, z] of CAFE_TABLES) {
    seats.push({ id: `${id}-1`, x, z: z - CAFE_CHAIR_OFFSET, rot: 0, zoneId: 'tables' });
    seats.push({ id: `${id}-2`, x, z: z + CAFE_CHAIR_OFFSET, rot: Math.PI, zoneId: 'tables' });
  }
  CAFE_STOOL_XS.forEach((x, i) => seats.push({ id: `stool-${i + 1}`, x, z: CAFE_STOOL_Z, rot: 0, zoneId: 'counter' }));
  seats.push({ id: 'sofa-1', x: CAFE_SOFA.x, z: CAFE_SOFA.z - 0.5, rot: -Math.PI / 2, zoneId: 'lounge' });
  seats.push({ id: 'sofa-2', x: CAFE_SOFA.x, z: CAFE_SOFA.z + 0.5, rot: -Math.PI / 2, zoneId: 'lounge' });
  for (const a of CAFE_ARMCHAIRS) seats.push({ id: a.id, x: a.x, z: a.z, rot: a.rot, zoneId: 'lounge' });
  seats.push({ id: 'game-1', x: CAFE_CHESS.x, z: CAFE_CHESS.z - 0.8, rot: 0, zoneId: 'tables' });
  seats.push({ id: 'game-2', x: CAFE_CHESS.x, z: CAFE_CHESS.z + 0.8, rot: Math.PI, zoneId: 'tables' });
  return seats;
}
