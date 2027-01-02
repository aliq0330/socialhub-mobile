import { createSight, type Sight, type SightLine } from '../../../kit/stage/sight';
import { WALL, type World } from '../engine/world';

export type { Sight };

/** What stops the eye: every wall as a line through its middle (its near half and its top stay in sight), and the doors while they are locked. */
export const linesOf = (w: World): readonly SightLine[] => [
  ...w.walls.map((b): SightLine => {
    const [x, z] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
    return b.x1 - b.x0 > b.z1 - b.z0 ? [b.x0 + WALL / 2, z, b.x1 - WALL / 2, z, -1] : [x, b.z0 + WALL / 2, x, b.z1 - WALL / 2, -1];
  }),
  ...w.doors.map((d, i): SightLine => (d.across ? [d.from, d.at, d.to, d.at, i] : [d.at, d.from, d.at, d.to, i])),
];
export { createSight };
