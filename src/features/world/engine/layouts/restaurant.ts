import type { Rect, Seat } from '../types.ts';

/**
 * The spatial data of the restaurant that the walking engine needs: its solid furniture and its 19 seats.
 * The 3D decoration (`rendering/three/decor/restaurant.ts`) is drawn around exactly these numbers.
 * The restaurant is 18 m by 18 m: the entrance and the host stand are at -z, the open kitchen with its pass counter and the pizza oven at +z,
 * the arched windows on the west wall, the wine rack on the east wall.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

/** The four dining tables (centre x, z, id prefix): each has four chairs, two on each long side. */
export const RESTAURANT_TABLES: ReadonlyArray<readonly [string, number, number]> = [
  ['a', -4.0, 2.0],
  ['b', 4.0, 2.0],
  ['c', -4.0, -3.0],
  ['d', 4.0, -3.0],
];
export const RESTAURANT_TABLE = { w: 1.9, d: 1.0 } as const;
/** The card table at the back right, with three chairs. */
export const RESTAURANT_GAME_TABLE = { x: 6.5, z: -6.5 } as const;
export const RESTAURANT_HOST_STAND = { x: 0, z: -7.5 } as const;
export const RESTAURANT_PASS = { z: 7.0, halfLength: 3.1, depth: 1.4 } as const;
export const RESTAURANT_OVEN = { x: 3.9, z: 8.0 } as const;
export const RESTAURANT_SIDEBOARD = { x: -8.65, z: -7.4 } as const;
export const RESTAURANT_PLANTS: ReadonlyArray<readonly [number, number]> = [[-7.9, -8.0], [7.9, -8.0], [8.0, 5.0], [-8.0, 5.0], [-8.2, -3.1], [8.1, 0.5], [8.1, -6.0], [-3.2, -7.8]];

/** Solid furniture the layout must collide with (kept next to the decoration so the two cannot drift apart). */
export const RESTAURANT_COLLIDERS: readonly Rect[] = [
  ...RESTAURANT_TABLES.map(([, x, z]) => rect(x, z, RESTAURANT_TABLE.w + 0.1, RESTAURANT_TABLE.d + 0.1)),
  rect(RESTAURANT_GAME_TABLE.x, RESTAURANT_GAME_TABLE.z, 1.1, 1.1),
  rect(RESTAURANT_HOST_STAND.x, RESTAURANT_HOST_STAND.z, 1.0, 0.6),
  rect(0, RESTAURANT_PASS.z, 2 * RESTAURANT_PASS.halfLength, RESTAURANT_PASS.depth), // the pass counter
  rect(-4.7, 8.5, 1.9, 0.8), // the range
  rect(-1.7, 8.5, 2.5, 0.8), // the prep table
  rect(RESTAURANT_OVEN.x, RESTAURANT_OVEN.z, 2.0, 1.6), // the pizza oven
  rect(6.12, 8.4, 1.6, 0.5), // vegetable baskets
  rect(8.7, -4.0, 0.3, 2.6), // the wine rack
  rect(RESTAURANT_SIDEBOARD.x, RESTAURANT_SIDEBOARD.z, 0.5, 1.5), // the waiters' sideboard
  ...RESTAURANT_PLANTS.map(([x, z]) => rect(x, z, 0.6, 0.6)),
];

/** The 19 seats: four chairs at each of the four tables and three at the card table. */
export function restaurantSeats(): Seat[] {
  const seats: Seat[] = [];
  for (const [id, x, z] of RESTAURANT_TABLES) {
    for (const [i, dx, dz, rot] of [[1, -0.5, -0.95, 0], [2, 0.5, -0.95, 0], [3, -0.5, 0.95, Math.PI], [4, 0.5, 0.95, Math.PI]] as const) {
      seats.push({ id: `${id}-${i}`, x: x + dx, z: z + dz, rot, zoneId: 'tables' });
    }
  }
  const g = RESTAURANT_GAME_TABLE;
  seats.push({ id: 'game-1', x: g.x, z: g.z - 0.85, rot: 0, zoneId: 'games' });
  seats.push({ id: 'game-2', x: g.x - 0.8, z: g.z + 0.4, rot: Math.PI / 2, zoneId: 'games' });
  seats.push({ id: 'game-3', x: g.x + 0.8, z: g.z + 0.4, rot: -Math.PI / 2, zoneId: 'games' });
  return seats;
}
