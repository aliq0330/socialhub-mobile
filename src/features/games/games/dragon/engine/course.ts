import { length } from '../../../kit/physics/num.ts';

/**
 * Where everything lies, in metres: the ledge everybody starts from (z from 0 to 7), the glass over the lava towards -z, and the nest behind it. The scene
 * is built from exactly these numbers.
 */
export const COLS = 3;
export const BODY = 0.3;
export const TILE = { w: 2.2, d: 1.9, stepX: 2.8, stepZ: 2.8, gap: 0.9 } as const;
export const START = { half: 4.6, back: 7, corner: 0.6, wall: 0.36 } as const;
export const NEST = { half: 4.5, deep: 8.6, corner: 2.6, egg: 1.02, eggZ: 4.6 } as const;
/** The ledge has a low wall on three sides (`wall` = its thickness): nobody falls off there. */
export function keepOnLedge(p: { x: number; z: number }): void {
  if (p.z < 0.7) return;
  const side = START.half - START.wall - BODY;
  p.x = Math.max(-side, Math.min(side, p.x));
  p.z = Math.min(START.back - START.wall - BODY, p.z);
}
/** How far beyond an edge a foot still finds hold. */
export const TOE = 0.13;

/** What is under the feet: nothing, the ledge, the nest, or `TILES` + number of the glass. */
export const NOTHING = -1;
export const LEDGE = 0;
export const EYRIE = 1;
export const TILES = 2;

export const tileX = (n: number): number => ((n % COLS) - 1) * TILE.stepX;
export const rowZ = (row: number): number => -(TILE.gap + TILE.d / 2 + row * TILE.stepZ);
export const tileZ = (n: number): number => rowZ(Math.floor(n / COLS));
/** Front edge of the nest, and its middle, for a bridge of so many rows. */
export const nestEdge = (rows: number): number => rowZ(rows - 1) - TILE.d / 2 - TILE.gap;
export const nestMid = (rows: number): number => nestEdge(rows) - NEST.eggZ;

/** Inside a rectangle whose corners are round. `from` is the edge towards +z. */
function inRound(x: number, z: number, half: number, from: number, deep: number, corner: number, toe: number): boolean {
  const ax = Math.abs(x);
  const dz = from - z;
  if (ax > half + toe || dz < -toe || dz > deep + toe) return false;
  const cx = ax - (half - corner);
  const cz = dz < corner ? corner - dz : dz > deep - corner ? dz - (deep - corner) : 0;
  return cx <= 0 || cz <= 0 || length(cx, cz) <= corner + toe;
}

/** Row whose glass lies under z, or -1 over a gap. */
export function rowAt(z: number, rows: number, toe = TOE): number {
  const row = Math.round((-z - TILE.gap - TILE.d / 2) / TILE.stepZ);
  return row >= 0 && row < rows && Math.abs(z - rowZ(row)) <= TILE.d / 2 + toe ? row : -1;
}
export function groundAt(x: number, z: number, rows: number, toe = TOE): number {
  if (inRound(x, z, START.half, START.back, START.back, START.corner, toe)) return LEDGE;
  if (inRound(x, z, NEST.half, nestEdge(rows), NEST.deep, NEST.corner, toe)) return EYRIE;
  const row = rowAt(z, rows, toe);
  if (row < 0) return NOTHING;
  const col = Math.round(x / TILE.stepX);
  if (Math.abs(col) > 1 || Math.abs(x - col * TILE.stepX) > TILE.w / 2 + toe) return NOTHING;
  return TILES + row * COLS + col + 1;
}

/** How far somebody has come, 0..1: the front of the ledge is 0, the nest 1. */
export const wayDone = (z: number, rows: number): number => Math.max(0, Math.min(1, z / nestEdge(rows)));
/** Places on the ledge at the start and after a fall: one line from the middle outwards, so that nobody stands in front of somebody's camera and all have the same way. */
export const startOf = (seat: number, seats: number): readonly [number, number] =>
  [(((seat + 1) >> 1) * (seat % 2 ? 1 : -1) - (seats % 2 ? 0 : 0.5)) * (seats > 5 ? 1.05 : 1.7), 3.2];
