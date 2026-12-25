import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** The neon arcade of Dev Top, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/giantball.py`. */
export const HALL = { w: 14, h: 10, high: 4.8 } as const;
/** The giant ball on its stand. */
export const BALL = { x: 7, z: 4.0, r: 1.25 } as const;
/** The shutter to the street, in the back wall. */
export const DOOR = { from: 5.2, to: 8.8 } as const;
export const COUNTER = { x0: 0.2, z0: 2.2, x1: 1.5, z1: 5.8 } as const;
export const STOOLS = [{ x: 2.0, z: 2.9, r: 0.22 }, { x: 2.0, z: 4.0, r: 0.22 }, { x: 2.0, z: 5.1, r: 0.22 }] as const;
export const MACHINES = { x0: 12.7, z0: 1.6, x1: 14, z1: 5.2, top: 2.0 } as const;
export const SOFAS = [{ x0: 1.2, z0: 8.9, x1: 4.6, z1: 9.9 }, { x0: 9.4, z0: 8.9, x1: 12.8, z1: 9.9 }] as const;
export const PLANTS = [{ x: 0.7, z: 0.8, r: 0.35 }, { x: 13.3, z: 0.8, r: 0.35 }] as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: BALL,
  rounds: [{ ...BALL, top: 2.4 }, ...STOOLS],
  // no gap in which a body could get stuck: counter with its stools, corners with their plants
  blocks: [{ ...COUNTER, x1: 2 }, ...PLANTS.map((p) => (p.x < HALL.w / 2 ? { x0: 0, z0: 0, x1: p.x + p.r, z1: p.z + p.r } : { x0: p.x - p.r, z0: 0, x1: HALL.w, z1: p.z + p.r })), MACHINES, ...SOFAS],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 7, z: 7.1 }, { x: 5.3, z: 1.9 }, { x: 8.7, z: 1.9 }, { x: 5.2, z: 6.6 }, { x: 8.8, z: 6.6 }, { x: 4.0, z: 5.2 }, { x: 10, z: 5.2 }, { x: 7, z: 8.4 }],
};
