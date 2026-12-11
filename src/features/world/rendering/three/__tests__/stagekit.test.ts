import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { createKit } from '../decor/kit.ts';
import { createStageKit } from '../decor/stagekit.ts';

/** The axis of a cylinder part in scene space (what the renderer builds: euler (rx, -ry, rz) in YXZ order; engine z is scene -z). */
function axisOf(p: { rx?: number; ry?: number; rz?: number }): THREE.Vector3 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, -(p.ry ?? 0), p.rz ?? 0, 'YXZ'));
  return new THREE.Vector3(0, 1, 0).applyQuaternion(q);
}

describe('stage kit: rod', () => {
  it('points a cylinder from one engine point to the other', () => {
    const cases: Array<[number[], number[]]> = [
      [[0, 1, 0], [0, 5, 0]],
      [[1, 2, 3], [4, 2, 3]],
      [[1, 2, 3], [1, 2, -6]],
      [[-2, 9, 4], [3, 1, -5]],
      [[5, 0, 5], [-5, 3, 1]],
      [[0, 4, 0], [0, 0, 0]],
    ];
    for (const [a, b] of cases) {
      const k = createKit(10, 10);
      createStageKit(k).rod(a[0]!, a[1]!, a[2]!, b[0]!, b[1]!, b[2]!, 0.02, '#FFFFFF');
      const p = k.parts[0]!;
      const want = new THREE.Vector3(b[0]! - a[0]!, b[1]! - a[1]!, -(b[2]! - a[2]!)).normalize();
      const got = axisOf(p);
      // a cylinder is the same either way up
      assert.ok(Math.abs(Math.abs(got.dot(want)) - 1) < 1e-6, `${a} → ${b}: axis ${got.toArray()} want ${want.toArray()}`);
      assert.ok(Math.abs(p.size[2]! - Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!)) < 1e-9, 'length');
      assert.deepEqual([p.x, p.y, p.z].map((n) => Math.round(n * 1e6) / 1e6), [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2]);
    }
  });

  it('a beam runs from its source to its target along the heading', () => {
    const k = createKit(10, 10);
    createStageKit(k).beam(1, 10, 2, 5, 0, 5, '#FF0000', 1, 0.2);
    const p = k.parts[0]!;
    assert.equal(p.shape, 'shaft');
    assert.ok(Math.abs(p.size[1]! - 10) < 1e-9, 'drop');
    assert.ok(Math.abs(p.size[2]! - 5) < 1e-9, 'run');
    assert.ok(Math.abs(Math.sin(p.ry!) - 4 / 5) < 1e-9 && Math.abs(Math.cos(p.ry!) - 3 / 5) < 1e-9, 'heading towards (+4, +3)');
  });
});
