import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** The changing room of Yakan Top, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/dodgeball.py`. */
export const HALL = { w: 14, h: 10, high: 4.6 } as const;
/** The rack in the middle; one ball bounces above it. */
export const STAND = { x: 7, z: 4.3, r: 0.95 } as const;
/** The tunnel to the court, in the back wall. */
export const DOOR = { from: 5.5, to: 8.5 } as const;
export const BENCHES = [{ x0: 1.5, z0: 2.4, x1: 2.1, z1: 6.8 }, { x0: 11.9, z0: 2.4, x1: 12.5, z1: 6.8 }] as const;
export const LOCKERS = [{ x0: 0, z0: 1.4, x1: 0.6, z1: 8.0, top: 2.1 }, { x0: 13.4, z0: 1.4, x1: 14, z1: 8.0, top: 2.1 }] as const;
export const CARTS = [{ x0: 2.0, z0: 0.35, x1: 3.4, z1: 1.15 }, { x0: 10.6, z0: 0.35, x1: 12.0, z1: 1.15 }] as const;
export const STANDS = { x0: 3.4, z0: 8.7, x1: 10.6, z1: 10 } as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: STAND,
  rounds: [STAND],
  blocks: [...BENCHES, ...LOCKERS, ...CARTS, STANDS],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 7, z: 6.9 }, { x: 5.55, z: 2.2 }, { x: 8.45, z: 2.2 }, { x: 5.2, z: 6.5 }, { x: 8.8, z: 6.5 }, { x: 4.0, z: 5.1 }, { x: 10, z: 5.1 }, { x: 7, z: 8.1 }],
};
