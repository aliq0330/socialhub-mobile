import type { Seat } from '../types.ts';

import { ring } from './builder.ts';

/**
 * Seats of the hotel lobby (28 m by 24 m): the glass front at -z, the reception at +z, two lounges on rugs left and right of the way in, the lifts in the
 * east wall, a library corner with a chess table in the north-west and the piano bar in the south-east. The building is tools/venues/scenes/hotel_lobby.py.
 */

/** Middles of the two lounges. */
export const LOBBY_LOUNGES: ReadonlyArray<readonly ['l' | 'm', number, number]> = [['l', -8.2, -3.2], ['m', 8.2, -3.2]];
export const LOBBY_CHESS = { x: -9.2, z: 6.2 } as const;

export function lobbySeats(): Seat[] {
  return [
    ...LOBBY_LOUNGES.flatMap(([id, x, z]): Seat[] => {
      const out = x < 0 ? -1 : 1;
      return [
        // two sofas that face each other, and two armchairs on the outer side
        { id: `${id}1`, x: x - 0.5, z: z - 2.05, rot: 0, zoneId: 'lounge' },
        { id: `${id}2`, x: x + 0.5, z: z - 2.05, rot: 0, zoneId: 'lounge' },
        { id: `${id}3`, x: x - 0.5, z: z + 2.05, rot: Math.PI, zoneId: 'lounge' },
        { id: `${id}4`, x: x + 0.5, z: z + 2.05, rot: Math.PI, zoneId: 'lounge' },
        { id: `${id}5`, x: x + out * 2.3, z: z - 0.65, rot: (-out * Math.PI) / 2, zoneId: 'lounge' },
        { id: `${id}6`, x: x + out * 2.3, z: z + 0.65, rot: (-out * Math.PI) / 2, zoneId: 'lounge' },
      ];
    }),
    ...ring('chess', LOBBY_CHESS.x, LOBBY_CHESS.z, [[0, -0.95], [0, 0.95]], 'library', true),
    { id: 'read-1', x: -12.1, z: 8.6, rot: 2.2, zoneId: 'library' },
    { id: 'read-2', x: -9.9, z: 10.2, rot: Math.PI, zoneId: 'library' },
  ];
}
