import { clamp, length } from '../../../kit/physics/num.ts';

import { DT } from './body.ts';
import { T, arenaOf, isles, windAt } from './isles.ts';
import { ARENAS, type MapId, type ModeId } from './maps.ts';
import type { World } from './body.ts';

/**
 * What is played for besides bursting balloons: the ring of the king's balloon, the nests of the stolen ones, the giant balloon and its gates.
 * Numbers and pure helpers; the steps themselves are in `sim.ts`.
 */
export const KING = { /** Seconds alone in the ring that win a round. */ need: 20, /** By number of people of the team in it. */ speed: [0, 1, 1.3, 1.5, 1.65], high: 6.5, over: T(15) } as const;
export const STEAL = { have: 5, need: 3, take: T(0.75), near: 2, home: 2.4, wait: T(9), /** Nobody can touch a thief so long. */ start: T(1.6) } as const;
export const GIANT = { r: 2.4, y: 5, side: 8, mouth: 2.6, dart: 1, push: 5.5, bomb: 6.5, over: T(15) } as const;
/** On the own isle a balloon comes back after so long, in the ways to play in which whoever falls returns. */
export const REFILL = T(3);

/** Where the nest of a team is: its isle's place and the nest's on it. */
export function nestAt(map: MapId, team: number): [number, number, number] {
  const a = ARENAS[map];
  const q = a.isles[team === 0 ? 1 : 2]!;
  const k = team === 0 ? 1 : -1;
  return [q.x + a.nest[0] * k, q.y, q.z + a.nest[1] * k];
}
/** The gate of the giant balloon stands before each home: a goal is the balloon through it. */
export const gateZ = (map: MapId): number => Math.abs(ARENAS[map].isles[1]!.z) - (map === 'pirate' ? 3.4 : 5.6);

/** The giant balloon: x, y, z and its speed. */
export type Big = [x: number, y: number, z: number, vx: number, vy: number, vz: number];
export const newBig = (): Big => [0, GIANT.y, 0, 0, 0, 0];
/** One step of it by itself: it hovers, brakes, keeps to the way between the gates and glances off masts and trunks. Also run ahead on the phones. */
export function drift(b: Big, w: World): void {
  const wind = windAt(w, w.c, w.seed, w.wind);
  b[3] += wind.x * wind.power * 0.5 * DT; b[5] += wind.z * wind.power * 0.25 * DT;
  const line = gateZ(w.map);
  // the nearer to a gate, the narrower the way: it always arrives in the ring
  const wide = GIANT.side + (GIANT.mouth - GIANT.side) * clamp((Math.abs(b[2]) - line * 0.45) / (line * 0.5), 0, 1);
  const out = Math.abs(b[0]) - wide;
  if (out > 0) b[3] += (b[0] > 0 ? -1 : 1) * out * 9 * DT;
  b[4] += (GIANT.y - b[1]) * 5 * DT;
  const brake = 1 - 0.7 * DT;
  b[3] *= brake; b[5] *= brake; b[4] *= 1 - 2.4 * DT;
  const v = length(b[3], b[5]);
  if (v > 13) { b[3] *= 13 / v; b[5] *= 13 / v; }
  b[0] += b[3] * DT; b[1] = Math.max(3.8, b[1] + b[4] * DT); b[2] += b[5] * DT;
  const at = isles(w, w.c);
  for (const s of arenaOf(w).stones) {
    const o = at[s.on]!;
    if (o.y + s.h < b[1] - GIANT.r * 0.6) continue;
    const [dx, dz] = [b[0] - o.x - s.x, b[2] - o.z - s.z];
    const d = length(dx, dz);
    const least = GIANT.r + s.r;
    if (d >= least || d < 0.01) continue;
    const [nx, nz] = [dx / d, dz / d];
    b[0] += nx * (least - d); b[2] += nz * (least - d);
    const into = b[3] * nx + b[5] * nz;
    if (into < 0) { b[3] -= nx * into * 1.5; b[5] -= nz * into * 1.5; }
  }
}

/** A stolen balloon that was dropped: whose it is, where, steps until it goes home by itself. */
export type Loose = [team: number, x: number, y: number, z: number, t: number];
/** The state of the way to play that everybody may see; what does not belong to it stays at its beginning. */
export interface Aim {
  /** Kral Balon: seconds in the ring by team; who holds it: 0, 1, -1 nobody, 2 both are there. */
  king: [number, number]; hold: number;
  /** Balon Kapmaca: balloons left in each nest, balloons each team has brought home, those that were dropped. */
  nest: [number, number]; got: [number, number]; loose: Loose[];
  /** Dev Balon. */
  big: Big | null;
}
export const newAim = (mode: ModeId): Aim => ({ king: [0, 0], hold: -1, nest: mode === 'steal' ? [STEAL.have, STEAL.have] : [0, 0], got: [0, 0], loose: [], big: mode === 'giant' ? newBig() : null });
