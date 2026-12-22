import type { RaisedArea, Seat } from '../types.ts';

/**
 * Seats and raised places of the stadium (60 m by 44 m): the pitch in the middle, five rows of seats with a concourse behind them on both long sides, the main gate at -x,
 * the players' tunnel and the scoreboard at +x. The upper tiers and the roof stand outside the ground people can walk on. The building is tools/venues/scenes/stadium.py.
 */
export const STADIUM_PITCH = { hx: 20.5, hz: 10 } as const;
export const STADIUM_ROWS = 5;
export const STADIUM_RISE = 0.36;
export const STADIUM_FRONT = 13.5;
export const STADIUM_ROW_DZ = 1.0;
export const STADIUM_HALF = 13.4;
export const STADIUM_BACK = 21.9;
export const stadiumRowZ = (row: number): number => STADIUM_FRONT + row * STADIUM_ROW_DZ;
export const stadiumRowHeight = (row: number): number => row * STADIUM_RISE;
/** Every second chair of a row can be taken; the chairs stand 0.72 m apart in four blocks. */
export const STADIUM_SEAT_XS = [1.5, 2.94, 4.38, 5.82, 8.0, 9.44, 10.88, 12.32].flatMap((x) => [-x, x]).sort((a, b) => a - b);

export const STADIUM_RAISED: readonly RaisedArea[] = [false, true].flatMap((fromBack) =>
  Array.from({ length: STADIUM_ROWS - 1 }, (_, i): RaisedArea => {
    const near = stadiumRowZ(i + 1) - 0.45;
    return {
      rect: { minX: -STADIUM_HALF, maxX: STADIUM_HALF, minZ: fromBack ? -STADIUM_BACK : near, maxZ: fromBack ? -near : STADIUM_BACK },
      height: stadiumRowHeight(i + 1),
      base: stadiumRowHeight(i),
      ramp: 0.3,
      ...(fromBack ? { fromBack } : {}),
    };
  }),
);

export function stadiumSeats(): Seat[] {
  const seats: Seat[] = [];
  for (let row = 0; row < STADIUM_ROWS; row += 1) {
    STADIUM_SEAT_XS.forEach((x, c) => {
      seats.push({ id: `n${row + 1}-${c + 1}`, x, z: stadiumRowZ(row), rot: Math.PI, zoneId: 'stands' });
      seats.push({ id: `s${row + 1}-${c + 1}`, x, z: -stadiumRowZ(row), rot: 0, zoneId: 'stands' });
    });
  }
  // the lounge behind the north stand, and the two team benches
  [-7.5, -6.7, -5.9, 5.9, 6.7, 7.5].forEach((x, i) => seats.push({ id: `v${i + 1}`, x, z: 19.9, rot: Math.PI, zoneId: 'vip' }));
  [-6.2, -5.4, -4.6, 4.6, 5.4, 6.2].forEach((x, i) => seats.push({ id: `t${i + 1}`, x, z: -11.35, rot: 0, zoneId: 'field' }));
  return seats;
}
