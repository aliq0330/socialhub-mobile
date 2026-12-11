import type { Rect, Seat } from '../types.ts';

/**
 * The spatial data of the home that the walking engine needs: its solid pieces and its ten seats.
 * The 3D decoration (`rendering/three/decor/home.ts`) is drawn around exactly these numbers.
 * The home is one open flat of 12 m by 10 m: the living room in the north-west (sofa facing the TV, an armchair), the kitchen in the north-east
 * with a breakfast island, the dining table in the east, the bedroom corner in the south-west, the front door in the south and the balcony door in the east wall.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const HOME_SOFA = { x: -3, z: 2.0, seatDx: 1.2 } as const;
export const HOME_ISLAND = { x: 3.6, z: 3.0, w: 2.4, d: 0.9 } as const;
export const HOME_DINING = { x: 3.6, z: -1.2, w: 1.8, d: 0.9 } as const;

export const HOME_COLLIDERS: readonly Rect[] = [
  rect(-3, 4.6, 2.6, 0.5), // the TV unit
  rect(-3, 1.45, 3.8, 0.4), // the back of the sofa (its seats are the layout's seats)
  rect(-3, 3.7, 1.4, 0.6), // the coffee table
  rect(0.1, 3.2, 0.3, 0.9), // the back of the armchair
  rect(-5.6, 3.5, 0.6, 1.8), // the bookcase on the west wall
  rect(3.1, 4.55, 5.2, 0.7), // the kitchen counter with the fridge at its east end
  rect(HOME_ISLAND.x, HOME_ISLAND.z, HOME_ISLAND.w, HOME_ISLAND.d), // the breakfast island
  rect(HOME_DINING.x, HOME_DINING.z, HOME_DINING.w, HOME_DINING.d), // the dining table
  rect(-4.6, -3.6, 2.2, 1.7), // the bed
  rect(-5.55, -2.2, 0.5, 0.5), // the bedside tables
  rect(-5.55, -4.65, 0.5, 0.5),
  rect(-5.6, -0.7, 0.6, 1.6), // the wardrobe
  rect(-1.6, -4.5, 1.0, 0.4), // the shoe rack by the door
  rect(5.5, 2.0, 0.6, 0.6), // the two big plants either side of the balcony door
  rect(5.5, -0.2, 0.6, 0.6),
];

/** Sofa `s1`–`s3` and armchair `a1` facing the TV, breakfast stools `k1`–`k2`, dining chairs `d1`–`d4`. */
export function homeSeats(): Seat[] {
  const seats: Seat[] = [];
  for (let i = 0; i < 3; i += 1) seats.push({ id: `s${i + 1}`, x: HOME_SOFA.x + (i - 1) * HOME_SOFA.seatDx, z: HOME_SOFA.z, rot: 0, zoneId: 'living-room' });
  seats.push({ id: 'a1', x: -0.6, z: 3.2, rot: -Math.PI / 2, zoneId: 'living-room' });
  seats.push({ id: 'k1', x: HOME_ISLAND.x - 0.7, z: 2.1, rot: 0, zoneId: 'kitchen' }, { id: 'k2', x: HOME_ISLAND.x + 0.7, z: 2.1, rot: 0, zoneId: 'kitchen' });
  seats.push({ id: 'd1', x: HOME_DINING.x - 0.75, z: HOME_DINING.z + 0.85, rot: Math.PI, zoneId: 'dining' }, { id: 'd2', x: HOME_DINING.x + 0.75, z: HOME_DINING.z + 0.85, rot: Math.PI, zoneId: 'dining' });
  seats.push({ id: 'd3', x: HOME_DINING.x - 0.75, z: HOME_DINING.z - 0.85, rot: 0, zoneId: 'dining' }, { id: 'd4', x: HOME_DINING.x + 0.75, z: HOME_DINING.z - 0.85, rot: 0, zoneId: 'dining' });
  return seats;
}
