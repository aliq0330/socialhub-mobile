import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** The dragon keepers' hall inside the volcano, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/dragon.py`. */
export const HALL = { w: 14, h: 10, high: 5.4 } as const;
/** The nest with the egg on its rock. */
export const NEST = { x: 7, z: 4.2, r: 1.25 } as const;
export const PILLARS = [{ x: 3, z: 1.7, r: 0.5, top: 5.4 }, { x: 11, z: 1.7, r: 0.5, top: 5.4 }, { x: 3, z: 7.4, r: 0.5, top: 5.4 }, { x: 11, z: 7.4, r: 0.5, top: 5.4 }] as const;
/** The arched window to the crater in the back wall: the arch begins at `spring`. */
export const WINDOW = { from: 4.2, to: 9.8, low: 0.9, spring: 2.6, high: 4.7 } as const;
/** Lava under glass: walked on, as in the game. */
export const CHANNELS = [{ x0: 0.55, x1: 1.55 }, { x0: 12.45, x1: 13.45 }] as const;
export const FIRES = [{ x: 3.9, z: 0.75, r: 0.38 }, { x: 10.1, z: 0.75, r: 0.38 }] as const;
/** The gate to the glass bridge. */
export const DOOR = { from: 5.6, to: 8.4 } as const;
export const HOARD = { x0: 11.9, z0: 8.3, x1: 13.8, z1: 9.8 } as const;
export const RACK = { x0: 0.2, z0: 8.7, x1: 2.4, z1: 9.8 } as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: NEST,
  rounds: [NEST, ...PILLARS, ...FIRES],
  blocks: [HOARD, RACK],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 7, z: 7.2 }, { x: 5.45, z: 1.9 }, { x: 8.55, z: 1.9 }, { x: 5.2, z: 6.8 }, { x: 8.8, z: 6.8 }, { x: 4.0, z: 5.4 }, { x: 10, z: 5.4 }, { x: 7, z: 8.6 }],
};
