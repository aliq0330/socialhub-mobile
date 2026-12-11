import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the nightclub that the walking engine needs: its solid pieces, its two VIP platforms and its 8 booth seats.
 * The 3D decoration (`rendering/three/decor/nightclub.ts`) is drawn around exactly these numbers.
 * The club is 28 m by 28 m: the DJ booth and the video wall are at +z, the bar along the south wall, the entrance in the south-east corner,
 * the dance floor (12 by 12 light tiles) in the middle and a VIP platform with two booths on each side wall.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const CLUB_RISER = { z: 11, w: 8.4, d: 3.4, height: 0.7 } as const;
export const CLUB_BAR = { z: -11.8, w: 13.4, d: 1.6 } as const;
export const CLUB_ENTRANCE = { x: 12, z: -13.8 } as const;
/** The two booths on each side platform: centre z; the sofa stands against the wall at x = ±13 and its two seats are 0.7 m either side of the centre. */
export const CLUB_BOOTH_Z: readonly number[] = [-6.8, -2.6];
export const CLUB_BOOTH_X = 13;
export const CLUB_BOOTH_SEAT_DZ = 0.7;
export const CLUB_TABLE = { dx: 1.15, w: 1.3, d: 0.8 } as const;
/** The platforms under the booths (0.18 m, entered from the dance floor side). */
export const CLUB_PLATFORMS: readonly RaisedArea[] = [-1, 1].map((s): RaisedArea => ({
  rect: { minX: Math.min(s * 11.4, s * 13.9), maxX: Math.max(s * 11.4, s * 13.9), minZ: -8.8, maxZ: -0.6 },
  height: 0.18,
  ramp: 0.5,
  sideRamp: 0.5,
}));

export const CLUB_COLLIDERS: readonly Rect[] = [
  rect(0, CLUB_RISER.z, CLUB_RISER.w, CLUB_RISER.d), // the DJ riser
  rect(0, 13.05, 14.6, 0.4), // the video wall and its two LED columns
  rect(-5.6, 10.2, 1.0, 0.8), // the speaker stacks beside the booth
  rect(5.6, 10.2, 1.0, 0.8),
  rect(-5, 9.6, 0.4, 0.4), // the truss legs over the DJ
  rect(5, 9.6, 0.4, 0.4),
  rect(-5, 12.6, 0.4, 0.4),
  rect(5, 12.6, 0.4, 0.4),
  rect(-6.4, -8.2, 0.4, 0.4), // the truss legs over the dance floor
  rect(6.4, -8.2, 0.4, 0.4),
  rect(-6.4, 4.6, 0.4, 0.4),
  rect(6.4, 4.6, 0.4, 0.4),
  rect(0, CLUB_BAR.z, CLUB_BAR.w, CLUB_BAR.d), // the bar counter
  rect(0, -13.6, 12.6, 0.6), // the back bar
  rect(-6.8, -12.6, 0.4, 2.6), // the ends of the bar's pocket, so nobody wanders in behind the counter
  rect(6.8, -12.6, 0.4, 2.6),
  rect(11, -12.6, 0.5, 0.5), // the two bouncers at the door
  rect(13, -11.6, 0.5, 0.5),
  rect(12.2, -11.0, 0.9, 0.6), // the scanner
  ...CLUB_BOOTH_Z.flatMap((z) => [-1, 1].map((s) => rect(s * (CLUB_BOOTH_X - CLUB_TABLE.dx), z, CLUB_TABLE.d + 0.1, CLUB_TABLE.w + 0.1))), // the booth tables
];

/** The 8 booth seats `l1`–`l4` (west, facing east) and `r1`–`r4` (east, facing west): two on each of the four sofas. */
export function clubSeats(): Seat[] {
  const seats: Seat[] = [];
  for (const [prefix, s, rot] of [['l', -1, Math.PI / 2], ['r', 1, -Math.PI / 2]] as const) {
    let n = 1;
    for (const zc of CLUB_BOOTH_Z) for (const dz of [-CLUB_BOOTH_SEAT_DZ, CLUB_BOOTH_SEAT_DZ]) {
      seats.push({ id: `${prefix}${n}`, x: s * CLUB_BOOTH_X, z: zc + dz, rot, zoneId: 'lounge' });
      n += 1;
    }
  }
  return seats;
}
