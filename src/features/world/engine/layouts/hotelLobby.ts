import type { Rect } from '../types.ts';

/**
 * The spatial data of the hotel lobby that the walking engine needs: its solid pieces. The seats (two rows of three armchairs) stay in `index.ts`.
 * The 3D decoration (`rendering/three/decor/hotelLobby.ts`) is drawn around exactly these numbers.
 * The lobby is 26 m by 22 m: the entrance with its revolving door in the south, a red runner to the reception desk and the key wall in the north,
 * a palm garden (west) and a piano on a dais (east) as two 4 by 4 m islands with a row of armchairs in front of each, four columns, the lifts in the east wall
 * and a standing chess table in front of a bookcase in the north-west corner.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const LOBBY_DESK = { z: 8, w: 8, d: 1.5 } as const;
/** The four free-standing columns. */
export const LOBBY_COLUMNS: ReadonlyArray<readonly [number, number]> = [[-4.6, 3], [4.6, 3], [-4.6, -8.2], [4.6, -8.2]];
export const LOBBY_ISLANDS: ReadonlyArray<readonly [number, number]> = [[-8, -2], [8, -2]];
export const LOBBY_CHESS = { x: -8, z: 5 } as const;
/** The big potted plants in the corners and beside the lifts. */
export const LOBBY_PLANTS: ReadonlyArray<readonly [number, number]> = [[-12, 10], [12, 10.4], [-12, -10], [12, -10], [12.1, 4.8]];
export const LOBBY_CART = { x: 7, z: -9 } as const;

export const LOBBY_COLLIDERS: readonly Rect[] = [
  rect(0, 9.0, LOBBY_DESK.w + 0.4, 3.8), // the reception desk and the space behind it (stops 0.1 m short of the wall, see arcade.ts)
  ...LOBBY_ISLANDS.map(([x, z]) => rect(x, z, 4, 4)),
  ...LOBBY_COLUMNS.map(([x, z]) => rect(x, z, 1.0, 1.0)),
  rect(LOBBY_CHESS.x, LOBBY_CHESS.z, 1.1, 1.1),
  rect(-12.7, 5.2, 0.4, 5.0), // the bookcase along the west wall (0.1 m short of the wall)
  ...LOBBY_PLANTS.map(([x, z]) => rect(x, z, 0.8, 0.8)),
  rect(LOBBY_CART.x, LOBBY_CART.z, 0.8, 1.3), // the luggage cart
];
