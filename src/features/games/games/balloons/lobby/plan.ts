import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** The balloon workshop of Balon Savaşı, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/balloons.py`. */
export const HALL = { w: 14, h: 10, high: 5.2 } as const;
/** The basket on its round stage; the player's own balloons pull at it. */
export const BASKET = { x: 7, z: 4.0, r: 1.25 } as const;
/** The great window to the clouds, in the back wall. */
export const GATE = { from: 4.2, to: 9.8, top: 3.7 } as const;
export const BENCH = { x0: 0, z0: 2.0, x1: 1.25, z1: 6.2 } as const;
export const RACK = { x0: 12.9, z0: 2.0, x1: 14, z1: 6.2 } as const;
export const BOTTLES = { x0: 0, z0: 0, x1: 1.7, z1: 0.95 } as const;
export const CRATES = { x0: 12.2, z0: 0, x1: 14, z1: 1.15 } as const;
export const SOFAS = [{ x0: 1.2, z0: 8.9, x1: 4.6, z1: 9.9 }, { x0: 9.4, z0: 8.9, x1: 12.8, z1: 9.9 }] as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: BASKET,
  rounds: [{ ...BASKET, top: 1.7 }],
  blocks: [BENCH, RACK, BOTTLES, CRATES, ...SOFAS],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 7, z: 7.1 }, { x: 5.3, z: 1.9 }, { x: 8.7, z: 1.9 }, { x: 5.2, z: 6.6 }, { x: 8.8, z: 6.6 }, { x: 4.0, z: 5.2 }, { x: 10, z: 5.2 }, { x: 7, z: 8.4 }],
};
