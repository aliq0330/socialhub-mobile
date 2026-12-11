import type { Rect, Seat } from '../types.ts';

/**
 * The spatial data of the festival ground that the walking engine needs: the main stage with the mixing tower in front of it, four food trucks with two picnic tables, the Ferris wheel's
 * foot, two market stalls, the ticket booths at the gate and six bean bags on the chill lawn. The 3D decoration (`rendering/three/decor/festival.ts`) is drawn around exactly these numbers.
 * The ground is 56 m wide (x) and 44 m deep (z); the stage is at +z, the gate at -z. Every collider stays 0.1 m or more inside the bounds, otherwise the renderer would take it for a wall.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const FESTIVAL_STAGE = { x: 0, z: 17, w: 18, d: 6, height: 1.2 };
export const FESTIVAL_FOH = { x: 0, z: 5.5, w: 3, d: 2.4 };
export const FESTIVAL_TRUCKS: ReadonlyArray<{ x: number; z: number; w: number; d: number }> = [-21, -13.5, -6, 21].map((x) => ({ x, z: -12.2, w: 6.4, d: 2.6 }));
export const FESTIVAL_TABLES: ReadonlyArray<readonly [number, number]> = [[-17.5, -7.5], [-9.5, -7.5]];
export const FESTIVAL_WHEEL = { x: 21, z: 8, hubY: 9.2, radius: 7.5 };
export const FESTIVAL_STALLS: ReadonlyArray<readonly [number, number]> = [[24.8, -2.5], [24.8, 1.5]];

export const FESTIVAL_COLLIDERS: readonly Rect[] = [
  rect(FESTIVAL_STAGE.x, FESTIVAL_STAGE.z, FESTIVAL_STAGE.w, FESTIVAL_STAGE.d),
  rect(FESTIVAL_FOH.x, FESTIVAL_FOH.z, FESTIVAL_FOH.w, FESTIVAL_FOH.d),
  ...FESTIVAL_TRUCKS.map((t) => rect(t.x, t.z, t.w, t.d)),
  ...FESTIVAL_TABLES.map(([x, z]) => rect(x, z, 1.6, 0.9)),
  rect(FESTIVAL_WHEEL.x, FESTIVAL_WHEEL.z, 2.4, 7.4), // the wheel's two feet and its machine house
  ...FESTIVAL_STALLS.map(([x, z]) => rect(x, z, 2.4, 3)),
  rect(-5, -19.8, 2.2, 2), // the ticket booths
  rect(5, -19.8, 2.2, 2),
];

/** Six bean bags on the chill lawn (they look at the stage) and four stools at the two picnic tables of the food court. */
export function festivalSeats(): Seat[] {
  const seats: Seat[] = Array.from({ length: 6 }, (_, i) => ({ id: `l${i + 1}`, x: -20, z: 4 + i * 2.4, rot: 0, zoneId: 'chill-lawn' }));
  FESTIVAL_TABLES.forEach(([x, z], i) => {
    seats.push({ id: `f${i * 2 + 1}`, x: x - 1.2, z, rot: Math.PI / 2, zoneId: 'food-trucks' });
    seats.push({ id: `f${i * 2 + 2}`, x: x + 1.2, z, rot: -Math.PI / 2, zoneId: 'food-trucks' });
  });
  return seats;
}
