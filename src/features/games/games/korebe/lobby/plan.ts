import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** The fountain court of Körebe, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/korebe.py`. */
export const HALL = { w: 13, h: 10, high: 4.9 } as const;
/** The marble fountain, and the lanterns over the court. */
export const FOUNTAIN = { x: 6.5, z: 4.4, r: 1.2 } as const;
export const LANTERNS = [{ x: 3.2, z: 2.6 }, { x: 9.8, z: 2.6 }, { x: 3.2, z: 7.2 }, { x: 9.8, z: 7.2 }] as const;
/** The door to the game, in the wall behind the people. */
export const DOOR = { from: 5.4, to: 7.6 } as const;
export const DIVANS = [{ x0: 0, z0: 2.3, x1: 1.0, z1: 7.7 }, { x0: 12.0, z0: 2.3, x1: 13, z1: 7.7 }] as const;
export const TABLES = [{ x: 1.75, z: 5.0, r: 0.42 }, { x: 11.25, z: 5.0, r: 0.42 }] as const;
export const URNS = [{ x: 0.7, z: 0.8, r: 0.36 }, { x: 12.3, z: 0.8, r: 0.36 }, { x: 0.7, z: 9.2, r: 0.36 }, { x: 12.3, z: 9.2, r: 0.36 }] as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: FOUNTAIN,
  rounds: [FOUNTAIN],
  // no gap in which a body could get stuck: a table belongs to its divan, an urn to its corner
  blocks: [...DIVANS, ...TABLES.map((t) => ({ x0: t.x - t.r, z0: t.z - t.r, x1: t.x + t.r, z1: t.z + t.r })).map((b) => (b.x0 < HALL.w / 2 ? { ...b, x0: 0 } : { ...b, x1: HALL.w })), ...URNS.map((u) => ({ x0: u.x < HALL.w / 2 ? 0 : u.x - u.r, x1: u.x < HALL.w / 2 ? u.x + u.r : HALL.w, z0: u.z < HALL.h / 2 ? 0 : u.z - u.r, z1: u.z < HALL.h / 2 ? u.z + u.r : HALL.h }))],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 6.5, z: 7.4 }, { x: 4.95, z: 2.2 }, { x: 8.05, z: 2.2 }, { x: 4.7, z: 6.9 }, { x: 8.3, z: 6.9 }, { x: 3.4, z: 5.4 }, { x: 9.6, z: 5.4 }, { x: 6.5, z: 8.7 }],
};
