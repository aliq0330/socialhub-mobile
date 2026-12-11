import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the concert arena that the walking engine needs: its solid pieces, its two VIP wings and its 6 VIP seats.
 * The 3D decoration (`rendering/three/decor/concert.ts`) is drawn around exactly these numbers.
 * The arena is 40 m by 40 m: the gate is at -z (between the two VIP wings), the stage with its photo pit at +z, the bar on the west wall, the merch stand on the east wall,
 * the mixing tower in the middle of the floor.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const CONCERT_STAGE = { z: 16, w: 16.6, d: 6.2, height: 1.4 } as const;
/** The crowd barrier of the photo pit: x from -9 to 9, open at both ends so the pit can be walked into. */
export const CONCERT_PIT_BARRIER = { z: 10.1, halfLength: 9 } as const;
export const CONCERT_FOH = { x: 0, z: -4.2, w: 4.4, d: 3.4 } as const;
export const CONCERT_BAR = { x: -17.9, z: -14, d: 8.4 } as const;
export const CONCERT_MERCH = { x: 18.3, z: -14, d: 7.0 } as const;
/** The six VIP sofas (centre x; the seat is on the left cushion, 0.6 m to the left) at this z, on the two wings' podium. */
export const CONCERT_VIP_X: readonly number[] = [-10.8, -7.2, -3.6, 3.6, 7.2, 10.8];
export const CONCERT_VIP_Z = -17.3;
export const CONCERT_VIP_SEAT_DX = -0.6;
/** The two VIP wings: a 0.35 m podium along the south wall (x from 2 to 13 on each side of the gate corridor), entered over its north edge (it rises towards -z) or from the sides. */
export const CONCERT_VIP_PODIUMS: readonly RaisedArea[] = [-1, 1].map((s): RaisedArea => ({
  rect: { minX: s * 7.5 - 5.5, maxX: s * 7.5 + 5.5, minZ: -19.9, maxZ: -14.1 },
  height: 0.35,
  ramp: 0.7,
  sideRamp: 0.5,
  fromBack: true,
}));
export const CONCERT_GATE = { z: -19.6, pillarX: 2.6, turnstileX: 1.2, turnstileZ: -18.4 } as const;

/** Solid pieces the layout must collide with (kept next to the decoration so the two cannot drift apart). */
export const CONCERT_COLLIDERS: readonly Rect[] = [
  rect(0, CONCERT_STAGE.z, CONCERT_STAGE.w, CONCERT_STAGE.d), // the stage
  rect(0, CONCERT_PIT_BARRIER.z, 2 * CONCERT_PIT_BARRIER.halfLength, 0.3), // the photo-pit barrier
  rect(-6.65, 10.9, 3.3, 1.1), // the two ground speaker stacks in the pit
  rect(6.65, 10.9, 3.3, 1.1),
  rect(CONCERT_FOH.x, CONCERT_FOH.z, CONCERT_FOH.w, CONCERT_FOH.d), // the mixing tower
  rect(-9.2, 12.4, 0.5, 0.5), // the two front rig pillars in the pit
  rect(9.2, 12.4, 0.5, 0.5),
  rect(-3.4, -3.0, 0.4, 0.4), // the two delay speaker poles
  rect(3.4, -3.0, 0.4, 0.4),
  rect(CONCERT_BAR.x, CONCERT_BAR.z, 1.4, CONCERT_BAR.d), // the bar counter
  rect(-19.6, CONCERT_BAR.z, 0.4, CONCERT_BAR.d), // the back bar
  rect(CONCERT_MERCH.x, CONCERT_MERCH.z, 1.4, CONCERT_MERCH.d), // the merch counter
  rect(-CONCERT_GATE.pillarX, CONCERT_GATE.z, 0.5, 0.5), // the gate's pillars
  rect(CONCERT_GATE.pillarX, CONCERT_GATE.z, 0.5, 0.5),
  rect(-CONCERT_GATE.turnstileX, CONCERT_GATE.turnstileZ, 0.2, 0.9), // the turnstiles
  rect(CONCERT_GATE.turnstileX, CONCERT_GATE.turnstileZ, 0.2, 0.9),
];

/** The 6 VIP seats, one on the left cushion of each sofa; every seat is open to everyone. */
export function concertSeats(): Seat[] {
  return CONCERT_VIP_X.map((x, i) => ({ id: `v${i + 1}`, x: x + CONCERT_VIP_SEAT_DX, z: CONCERT_VIP_Z, rot: 0, zoneId: 'vip' }));
}
