import { RACK_COLS, RACK_SLOTS } from '../engine/assist.ts';

/**
 * The classic Turkish rack (istaka) of the 3D table, after the owner's photo: a wedge with a vertical back, a sloped front in two
 * steps (lower ledge with a lip, upper ledge halfway up), white end caps. Units are metres; in the profile z points toward the player
 * and y up. Pure numbers, so the shape and the tile seats are tested; `scene.ts` extrudes the profile with three.js.
 */
export const RACK_WIDTH = 0.47;
export const TILE_W = 0.0285;
export const TILE_H = 0.041;
export const TILE_D = 0.009;
/** Distance between two tiles in a rack row and the x of the first one (15 tiles centred on a 0.47 m rack). */
export const SLOT_STEP = 0.0305;
export const SLOT_X0 = -((RACK_COLS - 1) * SLOT_STEP) / 2;

export const PROFILE: readonly (readonly [number, number])[] = [
  [-0.035, 0], [0.042, 0], [0.042, 0.011], [0.038, 0.011], [0.038, 0.006], [0.028, 0.006], [0.009, 0.044], [0.009, 0.048],
  [0.006, 0.048], [0.006, 0.044], [-0.005, 0.044], [-0.029, 0.085], [-0.035, 0.085],
];
export const CAP_PROFILE: readonly (readonly [number, number])[] = [[-0.037, -0.001], [0.044, -0.001], [0.044, 0.014], [0.012, 0.052], [-0.031, 0.088], [-0.037, 0.088]];
export const CAP_DEPTH = 0.004;
/** The two slopes the tile rows lean on: o = lower front end, e = upper back end (z, y). Row 1 (lower row) on the first, row 0 on the second. */
const SLOPES = [
  { o: [-0.005, 0.044], e: [-0.029, 0.085] },
  { o: [0.028, 0.006], e: [0.009, 0.044] },
] as const;

export interface TilePose { x: number; y: number; z: number; rx: number }

/** How a tile stands in a rack slot (rack-local): its centre and its lean (rotation about x; 0 = upright, face toward the player). */
export function slotPose(slot: number): TilePose {
  const row = Math.floor(slot / RACK_COLS) === 0 ? 0 : 1;
  const col = slot % RACK_COLS;
  const s = SLOPES[row] as (typeof SLOPES)[number];
  const dz = s.e[0] - s.o[0];
  const dy = s.e[1] - s.o[1];
  const len = Math.hypot(dz, dy);
  const u = [dz / len, dy / len] as const;
  const n = [u[1], -u[0]] as const;
  const lift = TILE_D / 2 + 0.0005;
  return {
    x: SLOT_X0 + col * SLOT_STEP,
    y: s.o[1] + (u[1] * TILE_H) / 2 + n[1] * lift,
    z: s.o[0] + (u[0] * TILE_H) / 2 + n[0] * lift,
    rx: -Math.atan2(-dz, dy),
  };
}

/** The same pose lifted up along the slope (the selected tile). */
export function liftedPose(slot: number, by = 0.012): TilePose {
  const p = slotPose(slot);
  return { x: p.x, y: p.y + by * Math.cos(p.rx), z: p.z - by * Math.sin(-p.rx), rx: p.rx };
}

export const SLOT_COUNT = RACK_SLOTS;
