import type { LobbyPlan } from '../../../kit/lobby/walk.ts';

/** Inside the old depot, where people wait for each other (metres; x to the right, z towards the viewer). Drawn by `tools/games/lobby/halls/copsrobbers.py`. */
export const HALL = { w: 14, h: 10, high: 4.6 } as const;
/** The round table with the loot; the player's own sack stands on it. */
export const TABLE = { x: 7, z: 4.2, r: 0.95, top: 0.8 } as const;
/** The shutter to the street, in the back wall. */
export const DOOR = { from: 5.1, to: 8.9 } as const;
/** The tea corner on the left, a cage with an open door on the right. */
export const COUNTER = { x0: 0.2, z0: 2.4, x1: 1.4, z1: 5.8 } as const;
export const STOOLS = [{ x: 1.9, z: 3.1, r: 0.22 }, { x: 1.9, z: 4.1, r: 0.22 }, { x: 1.9, z: 5.1, r: 0.22 }] as const;
export const CAGE = { x0: 11.6, z0: 1.4, x1: 14, z1: 5.4, top: 3.0 } as const;
export const BENCHES = [{ x0: 1.4, z0: 9.0, x1: 4.6, z1: 9.8 }, { x0: 9.4, z0: 9.0, x1: 12.6, z1: 9.8 }] as const;
export const CRATES = [{ x0: 0, z0: 0, x1: 1.7, z1: 1.3 }, { x0: 12.4, z0: 0, x1: 14, z1: 1.4 }] as const;
export const LAMPS = [{ x: 3.4, z: 2.6 }, { x: 10.6, z: 2.6 }, { x: 3.4, z: 7.2 }, { x: 10.6, z: 7.2 }] as const;

export const PLAN: LobbyPlan = {
  w: HALL.w, h: HALL.h, height: HALL.high, heart: TABLE,
  rounds: [TABLE],
  // no gap in which a body could get stuck: the counter with its stools, the corners with their crates
  blocks: [{ ...COUNTER, x0: 0, x1: 2.15 }, CAGE, ...BENCHES, ...CRATES],
  // the second and third stand opposite the first, so they are in the narrow picture of a phone held upright
  spots: [{ x: 7, z: 7.1 }, { x: 5.4, z: 2.0 }, { x: 8.6, z: 2.0 }, { x: 5.0, z: 6.4 }, { x: 9.0, z: 6.4 }, { x: 4.0, z: 4.8 }, { x: 10, z: 4.8 }, { x: 7, z: 8.4 }],
};
