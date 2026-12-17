/** Triangle reduction with meshoptimizer (quadric simplification that keeps the picture's seams and UVs in place). */
import { MeshoptSimplifier } from 'meshoptimizer';

import { fromRender, toRender, triCount, type Mesh } from './mesh.ts';

export const simplifierReady: Promise<void> = MeshoptSimplifier.ready;

export function simplifyMesh(m: Mesh, target: number): Mesh {
  if (triCount(m) <= target * 1.02) return m;
  const r = toRender(m);
  const run = (flags: Array<'Regularize' | 'Permissive'>) =>
    r.uv
      ? MeshoptSimplifier.simplifyWithAttributes(r.index, r.pos, 3, r.uv, 2, [0.4, 0.4], null, target * 3, 1, flags)[0]
      : MeshoptSimplifier.simplify(r.index, r.pos, 3, target * 3, 1, flags)[0];
  let index = run(['Regularize']);
  // seams can stop the reduction short of the budget: then they may be collapsed along (the picture is kept on both sides)
  if (index.length / 3 > target * 1.15) index = run(['Regularize', 'Permissive']);
  return fromRender(r.pos, r.uv, index);
}

/** Each triangle into four at its edge midpoints (UVs per corner follow). */
export function subdivide(m: Mesh): Mesh {
  const nv = m.pos.length / 3;
  const mids = new Map<number, number>();
  const extra: number[] = [];
  const mid = (a: number, b: number) => {
    const key = a < b ? a * nv + b : b * nv + a;
    let i = mids.get(key);
    if (i === undefined) {
      i = nv + extra.length / 3;
      mids.set(key, i);
      extra.push((m.pos[a * 3]! + m.pos[b * 3]!) / 2, (m.pos[a * 3 + 1]! + m.pos[b * 3 + 1]!) / 2, (m.pos[a * 3 + 2]! + m.pos[b * 3 + 2]!) / 2);
    }
    return i;
  };
  const nt = m.faces.length / 3;
  const faces = new Uint32Array(nt * 12);
  const uv = m.uv ? new Float32Array(nt * 24) : null;
  for (let t = 0; t < nt; t += 1) {
    const a = m.faces[t * 3]!, b = m.faces[t * 3 + 1]!, c = m.faces[t * 3 + 2]!;
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    faces.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], t * 12);
    if (uv && m.uv) {
      const o = t * 6;
      const A = [m.uv[o]!, m.uv[o + 1]!], B = [m.uv[o + 2]!, m.uv[o + 3]!], C = [m.uv[o + 4]!, m.uv[o + 5]!];
      const AB = [(A[0]! + B[0]!) / 2, (A[1]! + B[1]!) / 2], BC = [(B[0]! + C[0]!) / 2, (B[1]! + C[1]!) / 2], CA = [(C[0]! + A[0]!) / 2, (C[1]! + A[1]!) / 2];
      uv.set([...A, ...AB, ...CA, ...AB, ...B, ...BC, ...CA, ...BC, ...C, ...AB, ...BC, ...CA], t * 24);
    }
  }
  const pos = new Float64Array(m.pos.length + extra.length);
  pos.set(m.pos);
  pos.set(extra, m.pos.length);
  return { pos, faces, uv };
}
