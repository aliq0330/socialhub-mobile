/**
 * Skin weights of a long top (`skirtWeights`): in a stride the front of a coat must not split between the legs, and a short top
 * keeps the nearest-vertex weights exactly. The garments are tubes made here round the real woman's body (no garment file, RULES M.5).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadBody, type Body } from '../src/engine/body.ts';
import type { Mesh } from '../src/engine/mesh.ts';
import { skirtJoinHeight } from '../src/engine/legs.ts';
import { skinWeights, skirtWeights, type Skin } from '../src/engine/skin.ts';

const here = dirname(fileURLToPath(import.meta.url));
const body: Body = loadBody('female', new Uint8Array(readFileSync(join(here, '..', '..', '..', 'assets', 'avatars', 'female.glb'))));

/** An elliptical tube round the hips and both legs, from `top` down to `bottom` (m), `nu` columns round and `nv` rows. */
function tube(top: number, bottom: number, nu = 64, nv = 24): Mesh {
  const lm = body.lm;
  const A = lm.hipHalfWidth + 0.03, B = 0.13;
  const pos = new Float64Array(nu * (nv + 1) * 3);
  for (let j = 0; j <= nv; j += 1) for (let i = 0; i < nu; i += 1) {
    const a = (i / nu) * Math.PI * 2;
    const o = (j * nu + i) * 3;
    pos[o] = Math.sin(a) * A;
    pos[o + 1] = top + ((bottom - top) * j) / nv;
    pos[o + 2] = lm.hipZ + Math.cos(a) * B;
  }
  const faces: number[] = [];
  for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) {
    const a = j * nu + i, b = j * nu + ((i + 1) % nu), c = a + nu, d = b + nu;
    faces.push(a, c, b, b, c, d);
  }
  return { pos, faces: Uint32Array.from(faces), uv: null };
}

/** Linear blend skinning with the left thigh swung forward and the right one back by `deg` (a stride), every other joint at rest. */
function stride(m: Mesh, skin: Skin, deg: number): Float64Array {
  const rot = (side: 'Left' | 'Right') => {
    const a = ((side === 'Left' ? -deg : deg) * Math.PI) / 180;
    const o = body.joint(`${side}UpLeg`);
    return (p: [number, number, number]): [number, number, number] => {
      const y = p[1] - o[1], z = p[2] - o[2];
      return [p[0], o[1] + y * Math.cos(a) - z * Math.sin(a), o[2] + y * Math.sin(a) + z * Math.cos(a)];
    };
  };
  const L = rot('Left'), R = rot('Right');
  const chain = body.jointNames.map((n) => (/^Left(UpLeg|Leg|Foot|Toe)/.test(n) ? L : /^Right(UpLeg|Leg|Foot|Toe)/.test(n) ? R : null));
  const nv = m.pos.length / 3;
  const out = new Float64Array(nv * 3);
  for (let v = 0; v < nv; v += 1) {
    const p: [number, number, number] = [m.pos[v * 3]!, m.pos[v * 3 + 1]!, m.pos[v * 3 + 2]!];
    for (let s = 0; s < 4; s += 1) {
      const w = skin.weights[v * 4 + s]!;
      if (!w) continue;
      const f = chain[skin.joints[v * 4 + s]!];
      const q = f ? f(p) : p;
      for (let k = 0; k < 3; k += 1) out[v * 3 + k] += w * q[k]!;
    }
  }
  return out;
}

/** The largest edge stretch (posed length / rest length) of the triangles on the front centre below the crotch. */
function frontStretch(m: Mesh, posed: Float64Array): number {
  let worst = 1;
  const c = body.lm.crotchY;
  for (let t = 0; t < m.faces.length; t += 3) {
    const vs = [m.faces[t]!, m.faces[t + 1]!, m.faces[t + 2]!];
    if (!vs.every((v) => Math.abs(m.pos[v * 3]!) < 0.05 && m.pos[v * 3 + 1]! < c - 0.02 && m.pos[v * 3 + 2]! > body.lm.hipZ)) continue;
    for (let k = 0; k < 3; k += 1) {
      const a = vs[k]!, b = vs[(k + 1) % 3]!;
      const rest = Math.hypot(m.pos[a * 3]! - m.pos[b * 3]!, m.pos[a * 3 + 1]! - m.pos[b * 3 + 1]!, m.pos[a * 3 + 2]! - m.pos[b * 3 + 2]!);
      const now = Math.hypot(posed[a * 3]! - posed[b * 3]!, posed[a * 3 + 1]! - posed[b * 3 + 1]!, posed[a * 3 + 2]! - posed[b * 3 + 2]!);
      worst = Math.max(worst, now / rest);
    }
  }
  return worst;
}

test('the legs part above the lowest skin point between them (both bodies), below the hips', () => {
  const male = loadBody('male', new Uint8Array(readFileSync(join(here, '..', '..', '..', 'assets', 'avatars', 'male.glb'))));
  for (const b of [body, male]) {
    const j = skirtJoinHeight(b);
    assert.ok(j > b.lm.crotchY + 0.02 && j < b.lm.hipsY, `${b.sex}: ${j} (crotch ${b.lm.crotchY}, hips ${b.lm.hipsY})`);
  }
});

test('a long coat: in a stride the front centre stays together (both thighs and the hips), the old weights split it', () => {
  const lm = body.lm;
  const coat = tube(lm.waistY, lm.crotchY - 0.3);
  const nearest = skinWeights(coat.pos, body, 'top');
  const sk = skirtWeights(coat, nearest, body);
  assert.ok(sk.blended > 0);
  const before = frontStretch(coat, stride(coat, nearest, 20));
  const after = frontStretch(coat, stride(coat, sk.skin, 20));
  assert.ok(before > 10, `nearest weights should split the front (stretch ${before.toFixed(2)})`);
  assert.ok(after < 1.6, `skirt weights: front stretch ${after.toFixed(2)} (before ${before.toFixed(2)})`);
  // valid weights: four at most, normalised, no negative
  for (let v = 0; v < coat.pos.length / 3; v += 1) {
    let sum = 0;
    for (let s = 0; s < 4; s += 1) {
      assert.ok(sk.skin.weights[v * 4 + s]! >= 0);
      sum += sk.skin.weights[v * 4 + s]!;
    }
    assert.ok(Math.abs(sum - 1) < 1e-5, `vertex ${v}: weights sum ${sum}`);
  }
  // the centre at the hem follows the mix: both thighs and the hips
  const names = (v: number) => new Set([0, 1, 2, 3].filter((s) => sk.skin.weights[v * 4 + s]! > 0.1).map((s) => body.jointNames[sk.skin.joints[v * 4 + s]!]));
  const hemFront = coat.pos.length / 3 - 64; // last row, column 0 (x = 0, front)
  const n = names(hemFront);
  assert.ok(n.has('Hips') && n.has('LeftUpLeg') && n.has('RightUpLeg'), [...n].join(','));
});

test('a short top (hem above where the legs part) keeps exactly the nearest-vertex weights', () => {
  const lm = body.lm;
  const top = tube(lm.waistY + 0.1, skirtJoinHeight(body) + 0.01);
  const nearest = skinWeights(top.pos, body, 'top');
  const sk = skirtWeights(top, nearest, body);
  assert.equal(sk.blended, 0);
  assert.deepEqual(sk.skin.joints, nearest.joints);
  assert.deepEqual(sk.skin.weights, nearest.weights);
});
