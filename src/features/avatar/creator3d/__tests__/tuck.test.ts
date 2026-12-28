import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { moveWith, rimOf, skinAtHem, tubeOf, tuckUnder } from '../runtime/tuck.ts';

const AROUND = 24;
/** A round piece of cloth from `low` to `high`: rows of corners every `step` metres. */
function pipe(low: number, high: number, radius: number, step = 0.02) {
  const rows = Math.round((high - low) / step) + 1;
  const p: number[] = [];
  const index: number[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < AROUND; c += 1) {
      const a = (c / AROUND) * 2 * Math.PI;
      p.push(Math.sin(a) * radius, low + r * step, Math.cos(a) * radius);
      if (r === 0) continue;
      const [i, j] = [r * AROUND + c, r * AROUND + ((c + 1) % AROUND)];
      index.push(i, j, i - AROUND, j, j - AROUND, i - AROUND);
    }
  }
  return { positions: Float32Array.from(p), index: Uint16Array.from(index) };
}
const far = (p: Float32Array, v: number) => Math.hypot(p[v * 3]!, p[v * 3 + 2]!);

describe('a top over trousers (runtime/tuck.ts)', () => {
  it('draws wide trousers in under the hem, leaves them alone further down, and drops what nobody sees', () => {
    const top = pipe(1.05, 1.5, 0.15);
    const legs = pipe(0.6, 1.25, 0.2);
    const tube = tubeOf(top.positions, 'trunk', top.index)!;
    const left = tuckUnder(legs.positions, legs.index, tube)!;
    assert.ok(left.length < legs.index.length);
    for (let v = 0; v < legs.positions.length / 3; v += 1) {
      const y = legs.positions[v * 3 + 1]!;
      if (y > 1.05) assert.ok(far(legs.positions, v) < 0.146, `${y}`);
      if (y < 0.9) assert.ok(Math.abs(far(legs.positions, v) - 0.2) < 1e-6, `${y}`);
    }
  });

  it('a hem has no gaps where the corners of a coarse mesh lie far apart', () => {
    const top = pipe(1.05, 1.5, 0.15, 0.15);
    const tube = tubeOf(top.positions, 'trunk', top.index)!;
    for (const y of tube.hem) assert.ok(y < 1.1, `${y}`);
    for (const r of tube.radius) assert.ok(r > 0.14 && r < 0.151, `${r}`);
  });

  it('a short top that just reaches the waistband counts, one that ends under the bust does not', () => {
    assert.ok(tubeOf(pipe(1.2, 1.5, 0.15).positions));
    assert.equal(tubeOf(pipe(1.32, 1.5, 0.15).positions), null);
  });

  it('what lies under the top moves with it, and by itself further down; weights still add up', () => {
    const top = pipe(1.05, 1.5, 0.15);
    const legs = pipe(0.6, 1.25, 0.2);
    const n = legs.positions.length / 3;
    const skin = { joints: new Uint8Array(n * 4), weights: new Uint8Array(n * 4) };
    for (let v = 0; v < n; v += 1) skin.weights[v * 4] = 255; // all on joint 0
    const m = top.positions.length / 3;
    const its = { joints: new Uint8Array(m * 4).fill(7), weights: new Float32Array(m * 4).fill(0.25) }; // all on joint 7, in floats
    moveWith(legs.positions, skin, tubeOf(top.positions, 'trunk', top.index)!, its);
    for (let v = 0; v < n; v += 1) {
      const y = legs.positions[v * 3 + 1]!;
      const sum = [0, 1, 2, 3].reduce((s, i) => s + skin.weights[v * 4 + i]!, 0);
      assert.equal(sum, 255);
      if (y > 1.06) assert.equal(skin.joints[v * 4], 7);
      if (y < 0.94) assert.equal(skin.joints[v * 4], 0);
    }
  });

  it('a leg under a long coat goes its own way', () => {
    const coat = pipe(0.8, 1.5, 0.2);
    const legs = pipe(0.1, 1.2, 0.1);
    const n = legs.positions.length / 3;
    const skin = { joints: new Uint8Array(n * 4), weights: new Uint8Array(n * 4).fill(1) };
    const before = skin.weights.slice();
    moveWith(legs.positions, skin, tubeOf(coat.positions)!, { joints: new Uint8Array(coat.positions.length), weights: new Uint8Array(coat.positions.length).fill(64) });
    assert.deepEqual(skin.weights, before);
  });

  it('skin at the hem is not drawn where the trousers reach above it, and stays where they do not', () => {
    const top = pipe(1.15, 1.5, 0.15);
    const body = pipe(0.9, 1.5, 0.145);
    const tube = tubeOf(top.positions, 'trunk', top.index)!;
    assert.ok(skinAtHem(body.positions, body.index, tube, rimOf(pipe(0.6, 1.25, 0.2).positions, tube))!.length < body.index.length);
    assert.equal(skinAtHem(body.positions, body.index, tube, rimOf(pipe(0.6, 1.1, 0.2).positions, tube)), null);
  });
});
