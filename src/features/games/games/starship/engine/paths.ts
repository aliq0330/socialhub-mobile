import { createWays } from '../../../kit/arena/ways.ts';

import { BLOCKS, BODY, JOBS, LIGHT_PANEL, ROUNDS, SHIP, VALVES, WALLS, roomAt } from './ship.ts';

/** Ways through the ship for the computer players: how far every place is from a goal, on a grid of half metres. */
export function standable(x: number, z: number): boolean {
  if (roomAt(x, z) < 0) return false;
  const near = (b: { x0: number; z0: number; x1: number; z1: number }) => {
    const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
    const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
    return dx * dx + dz * dz < (BODY - 0.02) * (BODY - 0.02);
  };
  return !WALLS.some(near) && !BLOCKS.some(near) && !ROUNDS.some((c) => (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < (c.r + BODY - 0.02) * (c.r + BODY - 0.02));
}
const ways = createWays({ w: SHIP.w, h: SHIP.h, cell: 0.5, standable });
/** Metres to walk from one place to another. */
export const wayLength = ways.length;
/** Which way to walk now to get from a place to a goal; null = already there (as near as one can stand). */
export const wayTo = ways.to;
/** The ways to every job and repair (a step at a time, behind the loading screen): the row of lights shows them to everybody, the computer's players walk them. */
export const warmWays = (): Generator<void> => ways.warm([...JOBS, LIGHT_PANEL, ...VALVES]);

/** Points on the way to a goal, `gap` metres apart: the row of lights on the floor that shows a player where the next job is. */
export function trail(x: number, z: number, gx: number, gz: number, most: number, gap = 0.7): [number, number][] {
  const out: [number, number][] = [];
  let [px, pz] = [x, z];
  for (let n = 0; n < most; n += 1) {
    const d = wayTo(px, pz, gx, gz);
    if (!d) break;
    px += d[0] * gap;
    pz += d[1] * gap;
    out.push([px, pz]);
  }
  return out;
}
