/**
 * Skin weights: every garment vertex takes the joints and weights of its nearest body vertices (so the garment plays every clip
 * with the body). Fingers never pull the cloth (their weight goes to the hand); shoes follow only their own foot and toes; hair
 * follows the head (blending into the neck and upper back where it hangs below the head).
 */
import type { Body } from './body.ts';
import { skirtJoinHeight } from './legs.ts';
import { adjacency, smoothstep, type Mesh } from './mesh.ts';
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

/**
 * Below the crotch: how far down (m) the share of the skirt rule grows to its full value, how wide (|x|, m) the band round the
 * centre line is, and the smoothing rounds. Measured on a coat round the woman's legs in a 2 x 20° stride (`__tests__/skin.test.ts`):
 * the plan's first guess (0.12 m, 0.08 m, 4 rounds) left a 2x stretch on the front; these give about 1.5x (the nearest weights: 24x,
 * the split between the legs).
 */
export const SKIRT = { depth: 0.04, centre: 0.24, rounds: 6 } as const;

/**
 * Tops that reach below the crotch (a long coat, later dresses): the nearest-vertex weights tie the right half of the front to the
 * right thigh and the left half to the left one, so in a stride the front splits between the legs. Each vertex below the crotch
 * takes a share `s` of a mix of both thighs and the hips: 0 at the crotch, growing downwards and towards the centre line,
 * `s = smoothstep((c - y) / depth) * (1 - smoothstep(|x| / centre))` (`SKIRT`), then `w' = (1 - s) w + s (0.25 LeftUpLeg + 0.25 RightUpLeg
 * + 0.5 Hips)`, the four strongest kept and normalised, smoothed over the mesh's neighbours a few rounds (only below the crotch).
 * `skin` is per mesh vertex. A top whose hem lies above the crotch keeps its weights exactly.
 */
export function skirtWeights(m: Mesh, skin: Skin, body: Body, rounds: number = SKIRT.rounds): { skin: Skin; blended: number } {
  const nv = m.pos.length / 3;
  // where the two legs part (the landmark crotchY is the lowest skin point between them, lower on these bodies)
  const c = skirtJoinHeight(body);
  const below: number[] = [];
  for (let v = 0; v < nv; v += 1) if (m.pos[v * 3 + 1]! < c) below.push(v);
  if (!below.length) return { skin, blended: 0 };
  const J = (n: string) => body.jointIndex.get(n)!;
  const mix = new Map<number, number>([[J('LeftUpLeg'), 0.25], [J('RightUpLeg'), 0.25], [J('Hips'), 0.5]]);
  const joints = skin.joints.slice();
  const weights = skin.weights.slice();
  // dense weights of the vertices below the crotch (a map per vertex), so the smoothing can mix any joints
  const dense = new Map<number, Map<number, number>>();
  const own = (v: number) => {
    const acc = new Map<number, number>();
    for (let s = 0; s < 4; s += 1) {
      const w = skin.weights[v * 4 + s]!;
      if (w > 0) acc.set(skin.joints[v * 4 + s]!, (acc.get(skin.joints[v * 4 + s]!) ?? 0) + w);
    }
    return acc;
  };
  for (const v of below) {
    const x = m.pos[v * 3]!, y = m.pos[v * 3 + 1]!;
    const s = smoothstep((c - y) / SKIRT.depth) * (1 - smoothstep(Math.abs(x) / SKIRT.centre));
    const acc = own(v);
    for (const [j, w] of acc) acc.set(j, w * (1 - s));
    for (const [j, w] of mix) acc.set(j, (acc.get(j) ?? 0) + w * s);
    dense.set(v, acc);
  }
  if (rounds > 0) {
    const adj = adjacency(m);
    for (let r = 0; r < rounds; r += 1) {
      const next = new Map<number, Map<number, number>>();
      for (const v of below) {
        const acc = new Map<number, number>();
        const mine = dense.get(v)!;
        for (const [j, w] of mine) acc.set(j, w * 0.5);
        let n = 0;
        for (let e = adj.start[v]!; e < adj.start[v + 1]!; e += 1) n += 1;
        if (!n) {
          next.set(v, mine);
          continue;
        }
        for (let e = adj.start[v]!; e < adj.start[v + 1]!; e += 1) {
          const u = adj.list[e]!;
          // a neighbour above the crotch keeps its own weights (it is not smoothed, but it pulls)
          const theirs = dense.get(u) ?? own(u);
          for (const [j, w] of theirs) acc.set(j, (acc.get(j) ?? 0) + (w * 0.5) / n);
        }
        next.set(v, acc);
      }
      for (const [v, acc] of next) dense.set(v, acc);
    }
  }
  for (const [v, acc] of dense) {
    const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const tot = top.reduce((a, t) => a + t[1], 0) || 1;
    for (let s = 0; s < 4; s += 1) {
      joints[v * 4 + s] = top[s]?.[0] ?? 0;
      weights[v * 4 + s] = top[s] ? top[s]![1] / tot : 0;
    }
  }
  return { skin: { joints, weights }, blended: below.length };
}
