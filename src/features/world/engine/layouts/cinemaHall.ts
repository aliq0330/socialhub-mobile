import type { RaisedArea, Seat } from '../types.ts';

/**
 * Seats and stepped floor of the cinema (22 m by 26 m): the screen is at +z, the foyer at -z behind a wall with two curtained openings.
 * The rows rise away from the screen; the building around them is tools/venues/scenes/cinema_hall.py.
 */
export const CINEMA_ROWS = 6;
/** Rise from one row to the next (metres) and how long the step between two rows is. */
export const CINEMA_RISE = 0.25;
export const CINEMA_STEP = 0.4;
export const cinemaRowZ = (row: number): number => 4.6 - row * 1.5;
export const cinemaRowHeight = (row: number): number => row * CINEMA_RISE;
/** Half the width of the stepped block, and the back edge of its last row. */
export const CINEMA_TIER_HALF = 8.2;
export const CINEMA_TIER_BACK = -3.75;
/** Length of the long ramp that leads down from the top row to the cross aisle in front of the foyer wall. */
export const CINEMA_EXIT_RAMP = 2.4;

/** Front edge of the flat part of a row's step: the step up to the row lies in front of it. */
export const cinemaStepEdge = (row: number): number => cinemaRowZ(row) + 0.5;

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

/** Distance of the seats from the middle aisle. */
const SEAT_XS = [1.15, 2.05, 2.95, 3.85, 4.75, 5.65];
/** Back row: the middles of the six sofas for two. */
export const CINEMA_SOFAS = [-5.2, -3.4, -1.6, 1.6, 3.4, 5.2];

/** 60 armchairs in five rows and 12 places on the sofas of the back row, all looking at the screen. */
export function cinemaSeats(): Seat[] {
  const xs = [...SEAT_XS.map((x) => -x).reverse(), ...SEAT_XS];
  const seats: Seat[] = [];
  for (let row = 0; row < CINEMA_ROWS - 1; row += 1) xs.forEach((x, i) => seats.push({ id: `row-${row + 1}-${i + 1}`, x, z: cinemaRowZ(row), rot: 0, zoneId: 'seating' }));
  CINEMA_SOFAS.forEach((x, i) => [-0.42, 0.42].forEach((dx, j) => seats.push({ id: `couple-${i + 1}-${j + 1}`, x: x + dx, z: cinemaRowZ(CINEMA_ROWS - 1), rot: 0, zoneId: 'seating' })));
  return seats;
}
