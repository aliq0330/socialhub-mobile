import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ARM_SPREAD_MAX_DEG, outfitArmSpread, quatFromAxisAngle, quatMultiply, readArmSpread, rotateVector, spreadArm, type Quat } from '../engine/armSpread.ts';

const near = (a: readonly number[], b: readonly number[], eps = 1e-9) => a.every((x, i) => Math.abs(x - b[i]!) < eps);
const deg = (r: number) => (r * 180) / Math.PI;
const IDENTITY: Quat = [0, 0, 0, 1];

describe('arm clearance of bulky garments (engine/armSpread.ts)', () => {
  it('reads the garment extras: degrees in [0, max], anything else 0', () => {
    assert.equal(readArmSpread({ armSpread: 7 }), 7);
    assert.equal(readArmSpread({ armSpread: 99 }), ARM_SPREAD_MAX_DEG);
    for (const bad of [{}, null, undefined, { armSpread: -3 }, { armSpread: '7' }, { armSpread: Number.NaN }, { armSpread: Infinity }]) assert.equal(readArmSpread(bad), 0);
  });
  it('an outfit takes the largest value of its garments', () => {
    assert.equal(outfitArmSpread([]), 0);
    assert.equal(outfitArmSpread([0, 7, 3]), 7);
    assert.equal(outfitArmSpread([0, 40]), ARM_SPREAD_MAX_DEG);
  });
  it('a hanging left arm (model +x side) turns out to +x, the right arm to -x, by the asked angle', () => {
    const down: [number, number, number] = [0, -1, 0];
    const fwd: [number, number, number] = [0, 0, 1];
    const left = rotateVector(spreadArm(IDENTITY, IDENTITY, fwd, 8, 'left'), down);
    const right = rotateVector(spreadArm(IDENTITY, IDENTITY, fwd, 8, 'right'), down);
    assert.ok(left[0] > 0 && right[0] < 0, `${left} / ${right}`);
    assert.ok(Math.abs(deg(Math.atan2(left[0], -left[1])) - 8) < 1e-9);
    assert.ok(Math.abs(deg(Math.atan2(-right[0], -right[1])) - 8) < 1e-9);
    assert.ok(Math.abs(left[2]) < 1e-12 && Math.abs(right[2]) < 1e-12);
  });
  it('works in world space under any parent: the world rotation becomes D * P * L', () => {
    const P = quatFromAxisAngle([0.3, 1, -0.2], 1.1);
    const L = quatFromAxisAngle([1, 0.2, 0.4], -0.7);
    const fwd: [number, number, number] = [0.1, 0.05, 1];
    const out = spreadArm(L, P, fwd, 6, 'left');
    const want = quatMultiply(quatFromAxisAngle(fwd, (6 * Math.PI) / 180), quatMultiply(P, L));
    const got = quatMultiply(P, out);
    // the same rotation (a quaternion and its negative are the same turn)
    assert.ok(near(got, want, 1e-9) || near(got, want.map((x) => -x), 1e-9), `${got} vs ${want}`);
  });
  it('0 degrees leaves the arm as the clip has it', () => {
    const L = quatFromAxisAngle([0, 0, 1], 0.4);
    assert.deepEqual(spreadArm(L, IDENTITY, [0, 0, 1], 0, 'left'), L);
  });
});
