import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the cinema hall that the walking engine needs: its solid furniture, its 48 seats on six stepped rows and the floor heights.
 * The 3D decoration (`rendering/three/decor/cinema.ts`) is drawn around exactly these numbers.
 * The hall is 22 m wide and 26 m deep; the screen is at +z, the entrance and the foyer at -z. The rows rise away from the screen.
 */

const HX = 11;
const HZ = 13;

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const CINEMA_ROWS = 6;
/** Rise from one row to the next (metres) and how long the step between two rows is. */
export const CINEMA_RISE = 0.25;
export const CINEMA_STEP = 0.4;
export const cinemaRowZ = (row: number): number => 4.2 - row * 1.5;
export const cinemaRowHeight = (row: number): number => row * CINEMA_RISE;
/** Half the width of the stepped block, and the back edge of its last row. */
export const CINEMA_TIER_HALF = 5.4;
export const CINEMA_TIER_BACK = -4.05;
/** Length of the long ramp that leads down from the top row to the foyer floor. */
export const CINEMA_EXIT_RAMP = 2.5;

/** Front edge of the flat part of a row's step: the step up to the row lies in front of it. */
export const cinemaStepEdge = (row: number): number => cinemaRowZ(row) + 0.5;

/**
 * The stepped floor: one area per row (from the second row on), each a step of `CINEMA_RISE` over `CINEMA_STEP` metres, rising away from the screen,
 * and the long ramp behind the top row that leads back down to the foyer.
 */
export const CINEMA_TIERS: readonly RaisedArea[] = [
  ...Array.from({ length: CINEMA_ROWS - 1 }, (_, i): RaisedArea => ({
    rect: { minX: -CINEMA_TIER_HALF, maxX: CINEMA_TIER_HALF, minZ: CINEMA_TIER_BACK, maxZ: cinemaStepEdge(i + 1) },
    height: cinemaRowHeight(i + 1),
    base: cinemaRowHeight(i),
    ramp: CINEMA_STEP,
    fromBack: true,
  })),
  { rect: { minX: -CINEMA_TIER_HALF, maxX: CINEMA_TIER_HALF, minZ: CINEMA_TIER_BACK, maxZ: CINEMA_TIER_BACK }, height: cinemaRowHeight(CINEMA_ROWS - 1), ramp: CINEMA_EXIT_RAMP },
];

/** Solid furniture the layout must collide with (kept next to the decoration so the two cannot drift apart). */
export const CINEMA_COLLIDERS: readonly Rect[] = [
  rect(0, 11.9, 15.4, 1.4), // the stage in front of the screen
  { minX: -CINEMA_TIER_HALF - 0.1, maxX: -CINEMA_TIER_HALF + 0.05, minZ: CINEMA_TIER_BACK - CINEMA_EXIT_RAMP, maxZ: cinemaStepEdge(1) }, // side wall of the stepped block, left
  { minX: CINEMA_TIER_HALF - 0.05, maxX: CINEMA_TIER_HALF + 0.1, minZ: CINEMA_TIER_BACK - CINEMA_EXIT_RAMP, maxZ: cinemaStepEdge(1) }, // right
  rect(8.6, -8.8, 1.6, 5.2), // the snack counter
  rect(5.7, -11, 0.9, 2.6), // the lounge bench
  rect(-8.2, -10.8, 2.0, 0.8), // the ticket desk
  ...[
    [-HX + 0.9, -HZ + 1],
    [-HX + 0.9, HZ - 1.4],
  ].map(([x, z]) => rect(x!, z!, 0.7, 0.7)), // plants
];

const SEAT_XS = [-3.8, -2.9, -2.0, -1.1, 1.1, 2.0, 2.9, 3.8];
/** Back-row love seats: the centres of the four sofas and the offset of its two seats. */
export const CINEMA_LOVESEAT_CENTRES = [-3.35, -1.55, 1.55, 3.35];

/** The 48 seats: five rows of eight recliners and, in the back row, four love seats of two. */
export function cinemaSeats(): Seat[] {
  const seats: Seat[] = [];
  for (let row = 0; row < CINEMA_ROWS - 1; row += 1) SEAT_XS.forEach((x, c) => seats.push({ id: `row-${row + 1}-${c + 1}`, x, z: cinemaRowZ(row), rot: 0, zoneId: 'seating' }));
  const z = cinemaRowZ(CINEMA_ROWS - 1);
  CINEMA_LOVESEAT_CENTRES.forEach((cx, i) => [-0.4, 0.4].forEach((d, k) => seats.push({ id: `couple-${i + 1}-${k + 1}`, x: cx + d, z, rot: 0, zoneId: 'seating' })));
  return seats;
}
