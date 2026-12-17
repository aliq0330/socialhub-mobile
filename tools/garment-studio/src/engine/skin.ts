/**
 * Skin weights: every garment vertex takes the joints and weights of its nearest body vertices (so the garment plays every clip
 * with the body). Fingers never pull the cloth (their weight goes to the hand); shoes follow only their own foot and toes; hair
 * follows the head (blending into the neck and upper back where it hangs below the head).
 */
import type { Body } from './body.ts';
import type { Slot } from './params.ts';

export interface Skin {
  joints: Uint16Array;
  weights: Float32Array;
}

export function skinWeights(p: ArrayLike<number>, body: Body, slot: Slot): Skin {
  const nv = p.length / 3;
  const joints = new Uint16Array(nv * 4);
  const weights = new Float32Array(nv * 4);
  const J = (n: string) => body.jointIndex.get(n)!;
  // fingers -> their hand
  const remap = body.jointNames.map((name, j) => {
    const m = /^(Left|Right)Hand(?:Thumb|Index|Middle|Ring|Pinky)\d$/.exec(name);
    return m ? J(`${m[1]}Hand`) : j;
  });
  const set = (v: number, acc: Map<number, number>) => {
    const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const tot = top.reduce((a, t) => a + t[1], 0) || 1;
    top.forEach(([j, w], s) => {
      joints[v * 4 + s] = j;
      weights[v * 4 + s] = w / tot;
    });
  };
  if (slot === 'hair') {
    const head = J('Head'), neck = J('Neck'), spine2 = J('Spine2');
    const hy = body.joint('Head')[1], ny = body.joint('Neck')[1], sy = body.joint('Spine2')[1];
    for (let v = 0; v < nv; v += 1) {
      const y = p[v * 3 + 1]!;
      const acc = new Map<number, number>();
      if (y >= hy - 0.02) acc.set(head, 1);
      else if (y >= ny) {
        const f = (y - ny) / (hy - 0.02 - ny);
        acc.set(head, f);
        acc.set(neck, 1 - f);
      } else {
        const f = Math.min(1, Math.max(0, (y - sy) / (ny - sy)));
        acc.set(neck, f * 0.7);
        acc.set(head, f * 0.3);
        acc.set(spine2, 1 - f);
      }
      set(v, acc);
    }
    return { joints, weights };
  }
  const footJoints = [new Set([J('LeftFoot'), J('LeftToeBase')]), new Set([J('RightFoot'), J('RightToeBase')])];
  for (let v = 0; v < nv; v += 1) {
    const x = p[v * 3]!, y = p[v * 3 + 1]!, z = p[v * 3 + 2]!;
    const near = body.nearest(x, y, z, slot === 'shoes' ? 8 : 4);
    const acc = new Map<number, number>();
    const allowed = slot === 'shoes' ? footJoints[x > 0 ? 0 : 1]! : null;
    let total = 0;
    for (const bv of near) {
      const d = Math.hypot(body.pos[bv * 3]! - x, body.pos[bv * 3 + 1]! - y, body.pos[bv * 3 + 2]! - z);
      const wv = 1 / (d + 1e-4);
      for (let s = 0; s < 4; s += 1) {
        const w = body.weights[bv * 4 + s]! * wv;
        if (w <= 0) continue;
        const j = remap[body.joints[bv * 4 + s]!]!;
        if (allowed && !allowed.has(j)) continue;
        acc.set(j, (acc.get(j) ?? 0) + w);
        total += w;
      }
    }
    if (!total) acc.set(slot === 'shoes' ? J(x > 0 ? 'LeftFoot' : 'RightFoot') : J('Hips'), 1);
    set(v, acc);
  }
  return { joints, weights };
}
