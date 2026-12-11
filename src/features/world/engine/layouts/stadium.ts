import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the stadium that the walking engine needs: the two stepped stands (north and south of the pitch, five rows of ten seats each), the goals, the team benches,
 * the advertising boards, the kiosks, the ticket booths and the floodlight towers. The 3D decoration (`rendering/three/decor/stadium.ts`) is drawn around exactly these numbers.
 * The ground is 60 m long (x) and 44 m deep (z); the pitch is 44 m by 22 m in the middle, the main gate is at the west end.
 * Every collider stays 0.1 m or more inside the bounds, otherwise the renderer would take it for an outer wall and draw it as one.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const STADIUM_ROWS = 5;
export const STADIUM_RISE = 0.3;
export const STADIUM_STEP = 0.4;
/** Distance of the first row from the middle line, the distance between two rows and half the width of the stepped block. */
export const STADIUM_FRONT = 13.4;
export const STADIUM_ROW_DZ = 1.5;
export const STADIUM_HALF = 12.6;
export const STADIUM_BACK = 21.4;
/** Distance of a row (0..4) from the middle line, in front of which the seat looks at the pitch. */
export const stadiumRowZ = (row: number): number => STADIUM_FRONT + row * STADIUM_ROW_DZ;
export const stadiumRowHeight = (row: number): number => row * STADIUM_RISE;
export const STADIUM_SEAT_XS = [-10.5, -9, -7.5, -6, -4.5, 4.5, 6, 7.5, 9, 10.5];
export const STADIUM_PITCH = { hx: 22, hz: 11 };

/** The stepped floor of both stands: one area per row from the second on. The north stand rises towards +z, the south stand towards -z. */
export const STADIUM_TIERS: readonly RaisedArea[] = [
  ...Array.from({ length: STADIUM_ROWS - 1 }, (_, i): RaisedArea => ({
    rect: { minX: -STADIUM_HALF, maxX: STADIUM_HALF, minZ: stadiumRowZ(i + 1) - 0.5, maxZ: STADIUM_BACK },
    height: stadiumRowHeight(i + 1),
    base: stadiumRowHeight(i),
    ramp: STADIUM_STEP,
  })),
  ...Array.from({ length: STADIUM_ROWS - 1 }, (_, i): RaisedArea => ({
    rect: { minX: -STADIUM_HALF, maxX: STADIUM_HALF, minZ: -STADIUM_BACK, maxZ: -stadiumRowZ(i + 1) + 0.5 },
    height: stadiumRowHeight(i + 1),
    base: stadiumRowHeight(i),
    ramp: STADIUM_STEP,
    fromBack: true,
  })),
];

export const STADIUM_COLLIDERS: readonly Rect[] = [
  // side walls of the two stands
  ...[-1, 1].flatMap((sx) => [1, -1].map((sz) => rect(sx * (STADIUM_HALF + 0.2), sz * 16.8, 0.2, 9.4))),
  // the goals (net and frame)
  rect(-23.0, 0, 2.0, 7.6),
  rect(23.0, 0, 2.0, 7.6),
  // the team benches on the south touchline, outside the south stand
  rect(-19.5, -12.2, 4, 1.6),
  rect(19.5, -12.2, 4, 1.6),
  // the advertising boards along the two touchlines, with the stairs of each stand left open in the middle
  ...[-1, 1].flatMap((sx) => [1, -1].map((sz) => rect(sx * 8.0, sz * 11.9, 9.2, 0.14))),
  // the kiosks at the east end and the ticket booths at the west gate
  rect(26.6, -7, 2.4, 3),
  rect(26.6, 7, 2.4, 3),
  rect(-28.4, -5.5, 1.8, 2),
  rect(-28.4, 5.5, 1.8, 2),
  // the scoreboard legs
  rect(28.4, -4.5, 0.6, 0.6),
  rect(28.4, 4.5, 0.6, 0.6),
  // the floodlight towers at the four corners
  ...[-1, 1].flatMap((sx) => [1, -1].map((sz) => rect(sx * 26.8, sz * 18.4, 0.9, 0.9))),
];

/** The 100 seats: five rows of ten on each stand, with the stairs in the middle. The north stand looks towards -z, the south stand towards +z. */
export function stadiumSeats(): Seat[] {
  const seats: Seat[] = [];
  for (let row = 0; row < STADIUM_ROWS; row += 1) {
    STADIUM_SEAT_XS.forEach((x, c) => {
      seats.push({ id: `n${row + 1}-${c + 1}`, x, z: stadiumRowZ(row), rot: Math.PI, zoneId: 'stands' });
      seats.push({ id: `s${row + 1}-${c + 1}`, x, z: -stadiumRowZ(row), rot: 0, zoneId: 'stands' });
    });
  }
  return seats;
}
