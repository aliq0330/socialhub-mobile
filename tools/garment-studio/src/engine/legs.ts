/**
 * Measurements of the body's surface shared by the skin weights (`skin.ts`) and the garments made from the body (`fromBody.ts`):
 * the body welded into one surface, which side of the armhole a point is on, and the height where the two legs part.
 */
import type { Body } from './body.ts';
import { clipPlane } from './fit.ts';
import { boundaryEdges, filterFaces, fromRender, type Mesh } from './mesh.ts';

/** Distance along the arm's axis from the shoulder joint (the right arm mirrored onto the left). */
export function armAlong(body: Body, x: number, y: number, z: number): number {
  const a = body.lm.arm;
  return (Math.abs(x) - a.origin[0]) * a.dir[0] + (y - a.origin[1]) * a.dir[1] + (z - a.origin[2]) * a.dir[2];
}

/** On the arm (past the shoulder joint, above the armpit): the sleeve's side of the armhole. */
export function onArm(body: Body, x: number, y: number, z: number, at = -0.01): boolean {
  return armAlong(body, x, y, z) > at && y > body.lm.armpitY - 0.03;
}

const welded = new WeakMap<Body, Mesh>();
export function bodySurface(body: Body): Mesh {
  let m = welded.get(body);
  if (!m) {
    m = fromRender(body.pos, null, body.idx, 1e-6);
    welded.set(body, m);
  }
  return m;
}

const joins = new WeakMap<Body, number>();
/**
 * The lowest height at which the torso is one loop (above it a skirt can hang from the cloth): the landmark `crotchY` is the lowest
 * skin point between the legs, but the two legs' surfaces meet higher (measured: the woman 1.05 m, 13 cm above it; the man 1.01 m,
 * 7 cm above it). Measured on the body's surface: the first height, going up in 1 cm steps, where a horizontal cut leaves a single
 * loop round the hips (+ 1 cm).
 */
export function skirtJoinHeight(body: Body): number {
  let j = joins.get(body);
  if (j !== undefined) return j;
  const surf = bodySurface(body);
  const lm = body.lm;
  j = lm.crotchY + 0.06;
  for (let y = lm.crotchY + 0.02; y < lm.hipsY; y += 0.01) {
    let m = filterFaces(surf, (t) => [0, 1, 2].every((k) => {
      const v = surf.faces[t * 3 + k]!;
      const py = surf.pos[v * 3 + 1]!;
      return py > y - 0.03 && py < y + 0.06 && !onArm(body, surf.pos[v * 3]!, py, surf.pos[v * 3 + 2]!);
    }));
    m = clipPlane(m, [0, -1, 0], [0, y, 0]);
    // the boundary edges lying in the cut plane, joined into loops
    const parent = new Map<number, number>();
    const find = (a: number): number => {
      let r = a;
      while (parent.get(r) !== r) r = parent.get(r)!;
      return r;
    };
    for (const [u, v] of boundaryEdges(m)) {
      if (Math.abs(m.pos[u * 3 + 1]! - y) > 1e-4 || Math.abs(m.pos[v * 3 + 1]! - y) > 1e-4) continue;
      if (!parent.has(u)) parent.set(u, u);
      if (!parent.has(v)) parent.set(v, v);
      parent.set(find(u), find(v));
    }
    const loops = new Set([...parent.keys()].map(find)).size;
    if (loops === 1) {
      j = y + 0.01;
      break;
    }
  }
  joins.set(body, j);
  return j;
}

