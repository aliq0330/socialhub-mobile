import { TRACK, YARD } from '../engine/engine.ts';

/** Places on the board in fields from the middle (x to the right, z towards the seat of colour 0). Pure numbers. */
export interface Spot {
  x: number;
  z: number;
}

/** A quarter turn from one arm to the next one in playing direction. */
const turn = (p: Spot, times: number): Spot => {
  let { x, z } = p;
  for (let i = 0; i < times; i += 1) [x, z] = [-z || 0, x || 0];
  return { x, z };
};
const ARM: readonly Spot[] = [[-1, 5], [-1, 4], [-1, 3], [-1, 2], [-1, 1], [-2, 1], [-3, 1], [-4, 1], [-5, 1], [-5, 0]].map(([x, z]) => ({ x: x!, z: z! }));
const YARDS: readonly Spot[] = [[-4.55, 3.55], [-3.55, 3.55], [-4.55, 4.55], [-3.55, 4.55]].map(([x, z]) => ({ x: x!, z: z! }));
export const YARD_MIDDLE: Spot = { x: -4.05, z: 4.05 };

/** Where a pawn of this colour stands. */
export function spotOf(color: number, pawn: number, progress: number): Spot {
  if (progress === YARD) return turn(YARDS[pawn]!, color);
  if (progress >= TRACK) return turn({ x: 0, z: 4 - (progress - TRACK) }, color);
  const field = (progress + color * 10) % TRACK;
  return turn(ARM[field % 10]!, Math.floor(field / 10));
}

export const seatTurn = (p: Spot, color: number): Spot => turn(p, color);
/** Camera turn that puts this colour's arm at the bottom of the picture. */
export const seatYaw = (color: number): number => (-Math.PI / 2) * color;

/** Every field a pawn touches from one place to the other, the last one included. */
export function pathOf(color: number, pawn: number, from: number, to: number): Spot[] {
  if (from === YARD || to === YARD) return [spotOf(color, pawn, to)];
  return Array.from({ length: to - from }, (_, i) => spotOf(color, pawn, from + i + 1));
}
