import { createSight, type Sight, type SightLine } from '../../../kit/stage/sight';
import { DOORS, WALL, WALLS } from '../engine/ship';

export type { Sight };

/** What stops the eye on the ship: every wall as a line through its middle (its near half and its top stay in sight), and the doors while they are locked. */
export const SHIP_LINES: readonly SightLine[] = [
  ...WALLS.map((w): SightLine => {
    const [x, z] = [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2];
    return w.x1 - w.x0 > w.z1 - w.z0 ? [w.x0 + WALL / 2, z, w.x1 - WALL / 2, z, -1] : [x, w.z0 + WALL / 2, x, w.z1 - WALL / 2, -1];
  }),
  ...DOORS.map((d, i): SightLine => (d.across ? [d.from, d.at, d.to, d.at, i] : [d.at, d.from, d.at, d.to, i])),
];
export { createSight };
