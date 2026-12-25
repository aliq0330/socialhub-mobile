import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/**
 * The departure hall of "Gemideki Hain", where people wait for each other (metres; x to the right, z towards the viewer). The picture of the same hall
 * is built from these numbers by `tools/games/starship/lobby.py`.
 */
export const HALL = { w: 13, h: 9 } as const;
/** The table with the ship's blueprint in light above it. */
export const TABLE = { x: 6.5, z: 2.6, r: 0.8 } as const;
export const PODS = [{ x: 12.15, z: 2.2, r: 0.62 }, { x: 12.15, z: 3.75, r: 0.62 }] as const;
/** The window to space in the back wall, and the airlock to the ship in the left one. */
export const WINDOW = { from: 2.6, to: 10.4, low: 0.75, high: 2.8 } as const;
export const AIRLOCK = { from: 2.2, to: 4.4 } as const;

export const DESK = { x0: 0.3, z0: 0.2, x1: 2.2, z1: 0.9 } as const;
export const PLANTER = { x0: 10.8, z0: 0.2, x1: 12.7, z1: 0.85 } as const;
export const BENCH = { x0: 0.2, z0: 5.3, x1: 0.95, z1: 7.9 } as const;
export const CRATES = [{ x0: 11.3, z0: 6.7, x1: 12.6, z1: 8.0 }, { x0: 10.2, z0: 7.3, x1: 11.0, z1: 8.1 }] as const;

export const starshipHall: LobbyPlan = {
  w: HALL.w,
  h: HALL.h,
  rounds: [TABLE, ...PODS],
  blocks: [DESK, PLANTER, BENCH, ...CRATES],
  // around the table, faces to the viewer
  spots: [
    { x: 6.5, z: 5.0 }, { x: 4.9, z: 4.6 }, { x: 8.1, z: 4.6 }, { x: 3.4, z: 3.9 },
    { x: 9.6, z: 3.9 }, { x: 5.6, z: 6.5 }, { x: 7.4, z: 6.5 }, { x: 3.9, z: 6.1 },
  ],
};
