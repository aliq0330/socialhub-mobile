import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the game arcade that the walking engine needs: its solid pieces, the dance platform and the four lounge seats.
 * The 3D decoration (`rendering/three/decor/arcade.ts`) is drawn around exactly these numbers.
 * The arcade is 24 m by 20 m: four back-to-back blocks of upright cabinets, the tournament ring in the middle, claw machines along the west wall,
 * a dance machine and arcade hoops along the east wall, the prize counter and two lounge sofas at the north wall, the entrance with its token machines in the south.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

/** Centres of the four cabinet blocks; each is 6 m long and 1.2 m deep with eight cabinets on each side. */
export const ARCADE_BLOCKS: ReadonlyArray<readonly [number, number]> = [[-6, 4], [6, 4], [-6, -2], [6, -2]];
export const ARCADE_BLOCK = { w: 6, d: 1.2 } as const;
/** The prize counter (its back is closed off: nobody walks behind it). */
export const ARCADE_COUNTER = { z: 8.3, w: 7.8, d: 1.4 } as const;
/** The two lounge sofas at the north wall: centre x, centre z; each has two seats 0.55 m either side of the centre. */
export const ARCADE_SOFA_X: readonly number[] = [-8.4, 8.4];
export const ARCADE_SOFA_Z = 8.3;
export const ARCADE_SOFA_SEAT_DX = 0.55;
export const ARCADE_TABLE_Z = 6.9;
/** The dance machine's platform (0.16 m, entered from the south or the west). */
export const ARCADE_DANCE = { minX: 8.4, maxX: 10.4, minZ: 5.7, maxZ: 7.9, height: 0.16 } as const;
export const ARCADE_PLATFORMS: readonly RaisedArea[] = [{
  rect: { minX: ARCADE_DANCE.minX, maxX: ARCADE_DANCE.maxX, minZ: ARCADE_DANCE.minZ, maxZ: ARCADE_DANCE.maxZ },
  height: ARCADE_DANCE.height,
  ramp: 0.4,
  sideRamp: 0.4,
}];

export const ARCADE_COLLIDERS: readonly Rect[] = [
  ...ARCADE_BLOCKS.map(([x, z]) => rect(x, z, ARCADE_BLOCK.w, ARCADE_BLOCK.d)),
  rect(0, 8.75, ARCADE_COUNTER.w, 2.3), // the prize counter and the space behind it (stops 0.1 m short of the wall: a collider touching the boundary would be drawn as an outer wall)
  rect(-8.4, 6.9, 0.8, 0.8), // the two low tables in front of the sofas
  rect(8.4, 6.9, 0.8, 0.8),
  rect(-10.6, 9.2, 1.4, 0.9), // the two side tables beside the sofas
  rect(10.6, 9.2, 1.4, 0.9),
  rect(-11.1, -3.3, 0.9, 9.4), // the five claw machines along the west wall
  rect(10.85, 1.2, 2.0, 5.8), // the three arcade hoops along the east wall
  rect(10.55, 6.8, 0.3, 2.2), // the screen of the dance machine
  rect(10.5, -8, 2.3, 1.2), // the air hockey tables
  rect(-8.6, -6.6, 1.2, 2.3),
  rect(8.6, -6.6, 1.2, 2.3),
  rect(-1.3, 0.2, 0.6, 1.6), // the two versus screens on the tournament ring
  rect(1.3, 0.2, 0.6, 1.6),
  rect(0, 1.2, 0.7, 0.7), // the trophy stand
  rect(-3.2, -9.45, 0.9, 0.6), // the token machines beside the door
  rect(3.2, -9.45, 0.9, 0.6),
];

/** The four lounge seats `l1`–`l4`: two on each sofa, facing south. */
export function arcadeSeats(): Seat[] {
  const seats: Seat[] = [];
  let n = 1;
  for (const cx of ARCADE_SOFA_X) for (const dx of [-ARCADE_SOFA_SEAT_DX, ARCADE_SOFA_SEAT_DX]) {
    seats.push({ id: `l${n}`, x: cx + dx, z: ARCADE_SOFA_Z, rot: Math.PI, zoneId: 'lounge' });
    n += 1;
  }
  return seats;
}
