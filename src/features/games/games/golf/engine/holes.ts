/**
 * The course: twelve holes in units of one ball-lane tile, seen from above (x to the right, z towards the player: the tee is at the near end). Everything
 * the physics, the picture and the computer player need stands here once.
 */
export type P2 = readonly [number, number];
export type HoleId = 'warmup' | 'corner' | 'hourglass' | 'mill' | 'mushrooms' | 'pond' | 'castle' | 'terrace' | 'carousel' | 'pipe' | 'zigzag' | 'volcano';
export interface Hole {
  id: HoleId;
  par: number;
  level: 1 | 2 | 3;
  /** Outline of the green, and solid islands in it. */
  out: readonly P2[];
  islands?: readonly (readonly P2[])[];
  tee: P2;
  cup: P2;
  /** Round hills: x, z, radius, height (below 0 = a dent). */
  hills?: readonly (readonly [number, number, number, number])[];
  /** The ground climbs by `h` between z = `from` and z = `to`. */
  ramps?: readonly { from: number; to: number; h: number }[];
  sand?: readonly (readonly [number, number, number])[];
  /** x, z, half width, half depth. */
  water?: readonly (readonly [number, number, number, number])[];
  /** Springy mushrooms: x, z, radius. */
  posts?: readonly (readonly [number, number, number])[];
  /** Windmill (tunnel along z) with its sails in front; one full turn in `turn` seconds. */
  mill?: { x: number; z: number; turn: number };
  castle?: P2;
  /** A block that slides sideways: centre, half sizes, how far, seconds there and back. */
  slides?: readonly { x: number; z: number; w: number; d: number; far: number; turn: number }[];
  /** A turning beam: centre, half length, seconds per turn. */
  spins?: readonly { x: number; z: number; r: number; turn: number }[];
  /** Arrows that push: x, z, half width, half depth, direction. */
  boosts?: readonly { x: number; z: number; w: number; d: number; to: P2 }[];
  pipes?: readonly { from: P2; to: P2; out: P2 }[];
  /** The way from the tee to the cup, corner by corner. */
  way: readonly P2[];
}

/** Half width of the windmill's and the castle's opening, of the lane they stand in and half their depth. */
export const MILL = { open: 0.323, lane: 0.68, deep: 0.68 } as const;
export const CASTLE = { open: 0.255, lane: 0.68, deep: 0.204 } as const;

const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Eight corners. */
const ring = (x: number, z: number, r: number): P2[] => {
  const k = r * 0.7071;
  return [[x + r, z], [x + k, z + k], [x, z + r], [x - k, z + k], [x - r, z], [x - k, z - k], [x, z - r], [x + k, z - k]];
};

export const HOLES: readonly Hole[] = [
  { id: 'warmup', par: 2, level: 1, out: rect(-0.8, -3.5, 0.8, 3.5), tee: [0, 3], cup: [0, -2.9], hills: [[0, 0, 0.75, 0.13]], way: [[0, -2.9]] },
  { id: 'corner', par: 2, level: 1, out: [[-2.3, 3.4], [-0.7, 3.4], [-0.7, -1.2], [2.3, -1.2], [2.3, -2.8], [-1.5, -2.8], [-2.3, -2]], tee: [-1.5, 2.9], cup: [1.8, -2], way: [[-1.5, -1.9], [1.8, -2]] },
  { id: 'hourglass', par: 2, level: 1, out: [[-1.5, 3.4], [1.5, 3.4], [1.5, 1.6], [0.42, 0.3], [0.42, -0.3], [1.5, -1.6], [1.5, -3.4], [-1.5, -3.4], [-1.5, -1.6], [-0.42, -0.3], [-0.42, 0.3], [-1.5, 1.6]], tee: [0.8, 2.9], cup: [-0.75, -2.7], sand: [[0.75, -2.55, 0.5]], way: [[0, 0.4], [0, -0.9], [-0.75, -2.7]] },
  { id: 'mill', par: 3, level: 1, out: [[-1.3, 3.6], [1.3, 3.6], [1.3, 1.9], [0.68, 1.3], [0.68, -0.6], [1.6, -1.4], [1.6, -3.6], [-1.6, -3.6], [-1.6, -1.4], [-0.68, -0.6], [-0.68, 1.3], [-1.3, 1.9]], tee: [0.7, 3.1], cup: [-0.8, -2.9], mill: { x: 0, z: 0.35, turn: 6 }, way: [[0, 1.6], [0, -0.8], [-0.8, -2.9]] },
  { id: 'mushrooms', par: 3, level: 1, out: rect(-2, -3.4, 2, 3.4), tee: [0, 2.9], cup: [0, -2.7], posts: [[-0.75, 1.1, 0.24], [0.75, 1.1, 0.24], [0, 0, 0.3], [-1.2, -0.6, 0.24], [1.2, -0.6, 0.24], [-0.45, -1.5, 0.2], [0.45, -1.5, 0.2]], way: [[-0.62, 0.05], [-0.8, -1.5], [0, -2.7]] },
  { id: 'pond', par: 3, level: 2, out: [[-1, 3.6], [1, 3.6], [1, 2.4], [2.2, 1.2], [2.2, -1.2], [1, -2.4], [1, -3.6], [-1, -3.6], [-1, -2.4], [-2.2, -1.2], [-2.2, 1.2], [-1, 2.4]], tee: [0, 3.1], cup: [0, -3], water: [[0, 0, 1.1, 1.2]], way: [[-1.6, 0.9], [-1.6, -0.9], [0, -3]] },
  { id: 'castle', par: 3, level: 2, out: [[-1.4, 3.6], [1.4, 3.6], [1.4, 0.4], [0.68, -0.2], [0.68, -1.2], [1.4, -1.9], [1.4, -3.6], [-1.4, -3.6], [-1.4, -1.9], [-0.68, -1.2], [-0.68, -0.2], [-1.4, 0.4]], tee: [0, 3.1], cup: [0.7, -3], castle: [0, -0.7], slides: [{ x: 0, z: 1.3, w: 0.42, d: 0.14, far: 0.75, turn: 3.6 }], way: [[0, 0], [0, -1.4], [0.7, -3]] },
  { id: 'terrace', par: 3, level: 2, out: rect(-1.1, -3.6, 1.1, 3.6), tee: [0, 3.1], cup: [0.45, -2.9], ramps: [{ from: 1.2, to: -0.9, h: 0.5 }], sand: [[-0.55, -2.5, 0.42]], posts: [[0, 1.9, 0.2]], way: [[0.6, 1.6], [0.45, -2.9]] },
  { id: 'carousel', par: 3, level: 2, out: [[-0.7, 3.7], [0.7, 3.7], [0.7, 1.9], [1.9, 0.9], [1.9, -0.9], [0.7, -1.9], [0.7, -3.7], [-0.7, -3.7], [-0.7, -1.9], [-1.9, -0.9], [-1.9, 0.9], [-0.7, 1.9]], tee: [0, 3.2], cup: [0, -3.2], spins: [{ x: 0, z: 0, r: 1.35, turn: 5.5 }], way: [[0, 1.8], [0, -3.2]] },
  { id: 'pipe', par: 3, level: 3, out: rect(-2, -3.6, 2, 3.6), islands: [rect(-2, 0.4, 2, 0.75)], tee: [0, 3], cup: [1.3, -2.9], water: [[-1, -1.1, 0.95, 0.5]], posts: [[0, 1.7, 0.24]], pipes: [{ from: [-1.45, 1.15], to: [1.45, -0.1], out: [0, -1] }], way: [[-1.45, 1.15], [1.45, -1.4], [1.3, -2.9]] },
  { id: 'zigzag', par: 4, level: 3, out: [[-2.2, 3.6], [2.2, 3.6], [2.2, -3.6], [-2.2, -3.6]], islands: [rect(-2.2, 1.25, 0.9, 1.5), rect(-0.9, -1.5, 2.2, -1.25)], tee: [-1.6, 3], cup: [1.6, -2.9], boosts: [{ x: 0, z: 0, w: 0.8, d: 0.45, to: [-1, 0] }], posts: [[1.7, -0.2, 0.22], [-1.2, -2.6, 0.22]], way: [[1.55, 2.4], [1.55, 0.75], [-1.55, -0.3], [-1.55, -1.9], [1.6, -2.9]] },
  { id: 'volcano', par: 4, level: 3, out: ring(0, -0.6, 2.4), tee: [0, 1.05], cup: [0, -1.2], hills: [[0, -1.2, 1.35, 0.42]], sand: [[-1.55, -1.9, 0.4], [1.55, -1.9, 0.4]], way: [[0, -1.2]] },
];
