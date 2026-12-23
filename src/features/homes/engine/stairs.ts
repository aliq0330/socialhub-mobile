import { turn, type Rect } from './geom.ts';
import { SLAB, type HomeDoc, type Pt, type Stair } from './types.ts';

/** Depth of one step. */
const GOING = 0.26;

export interface Flight {
  steps: number;
  /** Height of one step and the whole climb. */
  rise: number;
  climb: number;
  /** Length on plan. */
  run: number;
  /** Middle of the lower and of the upper end. */
  foot: Pt;
  head: Pt;
  /** Direction of the climb. */
  dir: Pt;
  rect: Rect;
  /** The opening in the floor above: only where a head would touch it. */
  well: Rect;
}
/** Room for a head under the edge of the opening. */
const HEADROOM = 2;

export function flightOf(s: Pick<Stair, 'x' | 'z' | 'r' | 'w' | 'l'>, doc: Pick<HomeDoc, 'levels'>): Flight {
  const climb = (doc.levels[s.l] ?? 2.8) + SLAB;
  const steps = Math.max(8, Math.round(climb / 0.18));
  const run = steps * GOING;
  const dir = turn(0, -1, s.r * 90);
  const foot: Pt = [s.x - (dir[0] * run) / 2, s.z - (dir[1] * run) / 2];
  const head: Pt = [s.x + (dir[0] * run) / 2, s.z + (dir[1] * run) / 2];
  const along = Math.abs(dir[0]) > 0.5;
  const hx = along ? run / 2 : s.w / 2;
  const hz = along ? s.w / 2 : run / 2;
  const rect: Rect = { x0: s.x - hx, x1: s.x + hx, z0: s.z - hz, z1: s.z + hz };
  // whole steps that still fit under the floor above
  const under = Math.max(0, Math.floor(((climb - SLAB - HEADROOM) / climb) * steps)) * GOING;
  const well: Rect = { ...rect };
  if (dir[0] > 0.5) well.x0 += under;
  else if (dir[0] < -0.5) well.x1 -= under;
  else if (dir[1] > 0.5) well.z0 += under;
  else well.z1 -= under;
  return { steps, rise: climb / steps, climb, run, foot, head, dir: [Math.round(dir[0]), Math.round(dir[1])], rect, well };
}

/** How far up the flight a point is, 0 at the foot, 1 at the head. */
export function progress(f: Flight, x: number, z: number): number {
  return ((x - f.foot[0]) * f.dir[0] + (z - f.foot[1]) * f.dir[1]) / f.run;
}
