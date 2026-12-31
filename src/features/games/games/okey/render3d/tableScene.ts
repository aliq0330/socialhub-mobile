import type { TileId } from '../engine/tiles.ts';
import { RACK_COLS, RACK_SLOTS } from '../engine/assist.ts';
import { TILE_D } from './rackShape.ts';

/**
 * Where everything lies on the 3D table of classic Okey (docs/OKEY-3D.md). Pure numbers in metres on the cloth (x right, z toward me, y up
 * from the cloth), so the picture is the same on every phone and is tested. Seats are relative to the viewer like the flat table:
 * 0 = me (front), 1 = right, 2 = across, 3 = left. A 101 table does not use this file: its tiles lie exactly under the places of the flat
 * layout (`client/tableLayout.ts`), seen from above.
 */
export const TABLE_W = 1.5;
export const TABLE_L = 0.94;
/** Tiles on the cloth are drawn this much larger than the rack tiles, so they stay readable from my seat. */
export const CORNER_SCALE = 1.7;
export const MIDDLE_SCALE = 1.8;

export type Rel = 0 | 1 | 2 | 3;
export const relOf = (seat: number, me: number): Rel => ((seat - me + 4) % 4) as Rel;

/** Rotation about y of a seat: what turns the viewer's frame into that seat's frame (the seat looks toward the centre). */
export function seatAngle(rel: Rel): number {
  return rel === 0 ? 0 : rel === 1 ? Math.PI / 2 : rel === 2 ? Math.PI : -Math.PI / 2;
}

/** A tile lying on the cloth: centre, height of its centre, turn about y. */
export interface FlatTile { id: TileId; x: number; y: number; z: number; yaw: number }

/** The corner where the discards of a seat lie (in front of the next seat): mine bottom right, the right player's top right, and so on. */
export function discardSpot(rel: Rel): { x: number; z: number } {
  if (rel === 0) return { x: 0.5, z: 0.17 };
  if (rel === 1) return { x: 0.47, z: -0.27 };
  if (rel === 2) return { x: -0.47, z: -0.27 };
  return { x: -0.5, z: 0.17 };
}

/** So many discards are drawn in a corner: the newest on top, the ones before it peeping out from under it. */
export const DISCARD_SHOWN = 3;

export function discardTiles(pile: readonly TileId[], rel: Rel): FlatTile[] {
  const spot = discardSpot(rel);
  const out = spot.x > 0 ? 1 : -1;
  const shown = pile.slice(-DISCARD_SHOWN);
  return shown.map((id, i) => {
    const k = shown.length - 1 - i;
    return { id, x: spot.x + out * k * 0.021, y: TILE_D / 2 + i * TILE_D, z: spot.z + k * 0.004, yaw: -out * k * 0.12 };
  });
}

export const PILE_SPOT = { x: -0.087, z: -0.05 };
export const INDICATOR_SPOT = { x: 0.085, z: -0.05 };
/** The brass frame under the indicator (width, height, length) and the wood inside it. */
export const INDICATOR_FRAME = { w: 0.086, h: 0.012, l: 0.108 };

/** Face-down tiles drawn for the draw pile: two stacks, one tile for every five, at most five high. */
export function pileTiles(count: number): { x: number; y: number; z: number; yaw: number }[] {
  const n = count <= 0 ? 0 : Math.min(10, Math.max(1, Math.ceil(count / 5)));
  return Array.from({ length: n }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const level = Math.floor(i / 2);
    return { x: PILE_SPOT.x + side * 0.0272, y: TILE_D / 2 + level * TILE_D, z: PILE_SPOT.z, yaw: side * 0.008 * (level % 3) };
  });
}

/** Height of the draw pile (top of the stack above the cloth, before its scale): where its count sits. */
export function pileTop(count: number): number {
  return Math.ceil(pileTiles(count).length / 2) * TILE_D;
}

/** A rack around the table: centre on the cloth and turn about y. Mine is not here (it stands in its own picture at the bottom of the screen). */
export function rackSpot(rel: Rel): { x: number; z: number; yaw: number } {
  if (rel === 0) return { x: 0, z: 0.55, yaw: 0 };
  if (rel === 2) return { x: 0, z: -0.4, yaw: seatAngle(2) };
  return { x: rel === 1 ? 0.67 : -0.67, z: -0.07, yaw: seatAngle(rel) };
}

/** Rack slots of an opponent's hidden tiles: filled from the left, alternating rows, like a real player keeps them. */
export function hiddenSlots(count: number): number[] {
  const n = Math.max(0, Math.min(RACK_SLOTS, count));
  return Array.from({ length: n }, (_, i) => (i % 2) * RACK_COLS + Math.floor(i / 2));
}

/**
 * The camera of the classic table: above my seat, looking down like a player leaning in. The picture fills the whole screen; the table's
 * near edge goes on behind my rack. What must be seen is framed between two lines (screen points from the top): the far rack below `top`,
 * the two near corners above `near` (my rack) and `side` points in from the edges of the screen (my picture stands there). The tilt is fixed (`CAMERA_PITCH`); the field of view and a vertical shift of the picture
 * centre (a view offset) are solved so both lines hold. If the width does not fit, the picture zooms out keeping the near line.
 */
export const CAMERA_PITCH = 52;
export const NEAR_POINTS: readonly (readonly [number, number, number])[] = [[-0.56, 0, 0.225], [0.56, 0, 0.225]];
export const FAR_POINTS: readonly (readonly [number, number, number])[] = [[0, 0.092, -0.4], [-0.67, 0.092, -0.32], [0.67, 0.092, -0.32]];
const CAM_DIST = 1.65;

export interface CameraPlan {
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view and aspect of the virtual picture; the screen shows rows `offsetY .. offsetY + height` of it. */
  fov: number;
  aspect: number;
  fullHeight: number;
  offsetY: number;
}

/** Tangent-space position of a point seen from the camera at `pitch` aimed at the table centre (x right, y up). */
export function tangentOf(pitch: number, p: readonly [number, number, number]): { x: number; y: number } {
  const cy = Math.sin(pitch) * CAM_DIST;
  const cz = Math.cos(pitch) * CAM_DIST;
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  const fwd = -Math.sin(pitch) * dy - Math.cos(pitch) * dz;
  return { x: p[0] / fwd, y: (Math.cos(pitch) * dy - Math.sin(pitch) * dz) / fwd };
}

/** Screen row (points from the top) where a point lands with a plan (for tests and touch targets). */
export function screenRow(plan: CameraPlan, height: number, pitch: number, p: readonly [number, number, number]): number {
  const t = tangentOf(pitch, p).y;
  const h = Math.tan((plan.fov * Math.PI) / 360) * (height / plan.fullHeight);
  const c = (plan.fullHeight / 2 - plan.offsetY) / height;
  return (c - t / (2 * h)) * height;
}

export function planCamera(width: number, height: number, lines: { top: number; near: number; side?: number }, pitchDeg = CAMERA_PITCH): CameraPlan {
  const pitch = (pitchDeg * Math.PI) / 180;
  const sTop = lines.top / height;
  const sNear = Math.max(sTop + 0.2, lines.near / height);
  const tn = Math.min(...NEAR_POINTS.map((p) => tangentOf(pitch, p).y));
  const tf = Math.max(...FAR_POINTS.map((p) => tangentOf(pitch, p).y));
  const wide = (points: readonly (readonly [number, number, number])[]) => Math.max(...points.map((p) => Math.abs(tangentOf(pitch, p).x)));
  const aspect = width / height;
  const clear = Math.max(0.5, 1 - (2 * (lines.side ?? 0)) / width);
  const xm = Math.max(wide(FAR_POINTS), wide(NEAR_POINTS) / clear);
  // h = tan of half the screen's vertical view; c = where the picture centre sits (fraction of the screen from the top)
  const h = Math.max((tf - tn) / (2 * (sNear - sTop)), xm / (aspect * 0.98));
  const c = sNear + tn / (2 * h);
  const fullHeight = 2 * Math.max(c, 1 - c) * height;
  const offsetY = fullHeight / 2 - c * height;
  const fov = 2 * Math.atan(h * (fullHeight / height)) * (180 / Math.PI);
  return { position: [0, Math.sin(pitch) * CAM_DIST, Math.cos(pitch) * CAM_DIST], target: [0, 0, 0], fov, aspect: width / fullHeight, fullHeight, offsetY };
}

/**
 * The camera of a 101 table: almost straight down through a long lens, so the cloth is the flat table's cloth and a tile still shows its
 * front edge. The scene asks which point of the cloth lies under a point of the screen (`onCloth`) and lays the tiles there.
 */
export const BOARD_PITCH = 79;
export const BOARD_FOV = 13.5;
const BOARD_DIST = 3.08;
const BOARD_LOOK_Z = 0.03;

export function boardCamera(pitchDeg = BOARD_PITCH): { position: [number, number, number]; target: [number, number, number]; fov: number } {
  const p = (pitchDeg * Math.PI) / 180;
  return { position: [0, Math.sin(p) * BOARD_DIST, BOARD_LOOK_Z + Math.cos(p) * BOARD_DIST], target: [0, 0, BOARD_LOOK_Z], fov: BOARD_FOV };
}

/** The point of the cloth (y = 0) under a point of the screen, seen with the camera of a 101 table at rest. */
export function onCloth(width: number, height: number, x: number, y: number): { x: number; z: number } {
  const p = (BOARD_PITCH * Math.PI) / 180;
  const h = Math.tan((BOARD_FOV * Math.PI) / 360);
  const u = ((x / width) * 2 - 1) * h * (width / height);
  const v = (1 - (y / height) * 2) * h;
  // forward (0, -sin, -cos), up (0, cos, -sin), right (1, 0, 0)
  const dy = -Math.sin(p) + v * Math.cos(p);
  const dz = -Math.cos(p) - v * Math.sin(p);
  const cam = boardCamera().position;
  const k = cam[1] / -dy;
  return { x: u * k, z: cam[2] + dz * k };
}
