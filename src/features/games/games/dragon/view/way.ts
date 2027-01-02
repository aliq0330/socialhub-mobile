import type * as THREE from 'three';

import { NEST, TILE, nestEdge } from '../engine/course.ts';
import { RULES, type MapId } from '../engine/maps.ts';

/**
 * The rules know only a straight way. The stair of the clock tower goes round its middle in the picture alone: everything that is drawn passes through here.
 * `tools/games/dragon/worlds/clock.py` (`bend`) lights the tower with the same numbers.
 */
export const ROUND = 13;
export interface Way {
  /** From the place in the rules to the place in the picture; changes the vector itself. */
  point(v: THREE.Vector3): THREE.Vector3;
  /** How far whoever stands there is turned, added to the direction. */
  turn(z: number): number;
  /** Height of the way at a place, without steps. */
  lift(z: number): number;
  /** The same for the graphics chip: `vec3 way(vec3 c)`. */
  glsl: string;
}
export function wayOf(map: MapId, rows: number): Way {
  const { rise } = RULES[map];
  const edge = nestEdge(rows);
  if (map !== 'clock') return { point: (v) => v, turn: () => 0, lift: () => 0, glsl: 'vec3 way(vec3 c) { return c; }' }; // i18n-ignore: shader code
  const turn = (z: number): number => -Math.max(edge, Math.min(0, z)) / ROUND;
  const lift = (z: number): number => rise * Math.max(0, Math.min(rows + 1, (-z - TILE.gap - TILE.d / 2) / TILE.stepZ + 1));
  return {
    point(v) {
      const a = turn(v.z);
      const rest = v.z - Math.max(edge, Math.min(0, v.z));
      const [c, s, r] = [Math.cos(a), Math.sin(a), ROUND + v.x];
      v.x = -ROUND + r * c + rest * s;
      v.z = -r * s + rest * c;
      return v;
    },
    turn, lift,
    glsl: /* i18n-ignore: shader code */ `vec3 way(vec3 c) { float z = clamp(c.z, ${edge.toFixed(3)}, 0.0); float a = -z / ${ROUND.toFixed(1)}; float e = c.z - z; float r = ${ROUND.toFixed(1)} + c.x;
      return vec3(${(-ROUND).toFixed(1)} + r * cos(a) + e * sin(a), c.y + ${rise.toFixed(3)} * clamp((-c.z - ${(TILE.gap + TILE.d / 2).toFixed(3)}) / ${TILE.stepZ.toFixed(1)} + 1.0, 0.0, ${(rows + 1).toFixed(1)}), -r * sin(a) + e * cos(a)); }`,
  };
}
/** Everything that is played on ends here. */
export const farEnd = (rows: number): number => nestEdge(rows) - NEST.deep;
