import { clamp } from '../../../kit/physics/num.ts';

/** The court: x across, z along; team 0 (blue) stands at z > 0, team 1 (red) at z < 0. Metres. */
export const COURT = { x: 5.2, z: 9.2 } as const;
/** The boards the balls come back from: a little outside the lines, so that a ball at the boards can still be picked up. */
export const BOARDS = { x: 5.75, z: 9.75 } as const;
/** Nobody steps over the centre line. */
export const LINE = 0.3;
/** Where balls picked up in the opening rush must be carried back to before they may be thrown. */
export const ATTACK = 2.6;
export const BODY = 0.3;
export const BALL = 0.15;

/** +1 for the blue half, -1 for the red one. */
export const half = (team: number): 1 | -1 => (team === 0 ? 1 : -1);

/** Keeps a body in its own half; `back` = how far back the half reaches right now. */
export function settle(p: { x: number; z: number }, team: number, back: number): void {
  p.x = clamp(p.x, -COURT.x, COURT.x);
  const h = half(team);
  p.z = h * clamp(p.z * h, LINE, back);
}

/** Where somebody who is out watches from: beside the own half, behind the boards. */
export function bench(team: number, n: number): readonly [number, number] {
  return [(n % 2 === 0 ? 1 : -1) * 6.75, half(team) * (2.2 + (n >> 1) * 1.5)];
}
