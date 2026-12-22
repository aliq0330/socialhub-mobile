import type { RaisedArea, Seat } from '../types.ts';

import { ring, seatRow } from './builder.ts';

/**
 * Seats of the game arcade (30 m by 24 m): racing seats along the west wall, the console lounge in the north-west, okey and tavla tables in the
 * south-west, pool in the south-east, the tournament stage at +z. The building is tools/venues/scenes/game_arcade.py.
 */

/** The tournament stage: 0.35 m, entered over a ramp along its whole front. */
export const ARCADE_STAGE: RaisedArea = { rect: { minX: -5, maxX: 5, minZ: 8, maxZ: 12 }, height: 0.35, ramp: 1 };

/** The square game tables (okey, tavla) in the south-west corner. */
export const ARCADE_TABLES: ReadonlyArray<readonly [number, number]> = [[-12.2, -9.2], [-12.2, -5.6], [-8.6, -9.2], [-8.6, -5.6]];

export function arcadeSeats(): Seat[] {
  const away = 0.78;
  return [
    ...seatRow('race-', 5, -13.45, -2, 0, 1.45, -Math.PI / 2, 'cabinets'),
    // the two players on the stage look at each other's screens
    { id: 'match-1', x: -2.6, z: 10.1, rot: Math.PI / 2, zoneId: 'tournament' },
    { id: 'match-2', x: 2.6, z: 10.1, rot: -Math.PI / 2, zoneId: 'tournament' },
    // the console lounge: a sofa and two beanbags before the big television
    { id: 'l1', x: -11.2, z: 7.25, rot: 0, zoneId: 'lounge' },
    { id: 'l2', x: -10.35, z: 7.25, rot: 0, zoneId: 'lounge' },
    { id: 'l3', x: -13.1, z: 8.6, rot: 0.5, zoneId: 'lounge' },
    { id: 'l4', x: -8.4, z: 8.6, rot: -0.5, zoneId: 'lounge' },
    ...ARCADE_TABLES.flatMap(([x, z], i) => ring(`table-${i + 1}`, x, z, [[0, -away], [away, 0], [0, away], [-away, 0]], 'tables')),
    ...seatRow('bar-', 4, 12.1, 6.4, 0, 1.0, Math.PI / 2, 'snack-bar'),
  ];
}
