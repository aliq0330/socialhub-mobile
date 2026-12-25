import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** The classroom of "Hangisi Sahte?" at night, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/hideseek.py`. */
export const HALL = { w: 13, h: 10, high: 4.0 } as const;
/** The round carpet with the chair that is not a chair. */
export const CARPET = { x: 6.5, z: 4.4, r: 1.7 } as const;
export const CHAIR = { x: 6.5, z: 4.4, r: 0.42 } as const;
/** Tall windows in the left wall: moonlight. */
export const WINDOWS = [{ from: 1.3, to: 3.3 }, { from: 4.0, to: 6.0 }, { from: 6.7, to: 8.7 }] as const;
/** The door to the corridor, in the right wall. */
export const DOOR = { from: 5.2, to: 7.2 } as const;
export const DESK = { x0: 2.4, z0: 0.9, x1: 4.6, z1: 1.7 } as const;
export const SHELVES = { x0: 9.4, z0: 0, x1: 12.6, z1: 0.5, top: 2.5 } as const;
export const LOCKERS = { x0: 1.2, z0: 9.45, x1: 6.0, z1: 10, top: 2.0 } as const;
export const BENCH = { x0: 7.0, z0: 9.3, x1: 11.4, z1: 9.9 } as const;
export const DESKS = [{ x0: 10.6, z0: 1.9, x1: 11.9, z1: 2.6 }, { x0: 10.6, z0: 3.6, x1: 11.9, z1: 4.3 }] as const;
export const GLOBE = { x: 5.4, z: 0.75, r: 0.32 } as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: CARPET,
  rounds: [CHAIR, GLOBE],
  // no gap in which a body could get stuck: the desk and the globe are one
  blocks: [{ ...DESK, x1: GLOBE.x }, SHELVES, LOCKERS, BENCH, ...DESKS],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 6.5, z: 6.9 }, { x: 5.2, z: 2.3 }, { x: 7.95, z: 2.3 }, { x: 4.8, z: 6.4 }, { x: 8.2, z: 6.4 }, { x: 3.7, z: 5.0 }, { x: 9.3, z: 5.0 }, { x: 6.5, z: 8.3 }],
};
