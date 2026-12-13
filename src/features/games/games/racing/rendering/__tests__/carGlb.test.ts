import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { VEHICLES } from '../../engine/vehicles.ts';
import { decodeBase64, readCarGlb } from '../carGlb.ts';
import { CAR_MESHES } from '../carMeshes.data.ts';

const WHEELS = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'];

describe('racing car models (Kenney Car Kit, baked)', () => {
  it('decodes base64 like the platform does', () => {
    for (const text of ['', 'TQ==', 'TWE=', 'TWFu', 'aGVsbG8gd29ybGQ=']) {
      assert.deepEqual(Buffer.from(decodeBase64(text)), Buffer.from(text, 'base64'));
    }
  });

  it('has a readable model for every car', () => {
    for (const v of VEHICLES) {
      const entry = CAR_MESHES[v.id];
      assert.ok(entry, `${v.id} has a model`);
      const data = readCarGlb(decodeBase64(entry.glb));
      assert.deepEqual(data.parts.map((p) => p.name).sort(), ['body', ...WHEELS].sort(), v.id);
      const body = data.parts.find((p) => p.name === 'body')!;
      const materials = data.meshes[body.mesh]!.map((p) => p.material);
      assert.ok(materials.includes('paint'), `${v.id} body has a paint part`);
      assert.ok(materials.includes('base'), `${v.id} body has a base part`);
      // Mobile budget: a car stays well under 3000 triangles and its wheels are on the ground (Kenney: y = 0).
      assert.ok(data.triangles > 500 && data.triangles < 3000, `${v.id} triangles ${data.triangles}`);
      assert.ok(Math.abs(data.min[1]) < 0.02, `${v.id} sits on the ground (${data.min[1]})`);
      assert.ok(data.max[2] - data.min[2] > 2, `${v.id} has a length`);
      for (const w of WHEELS) {
        const part = data.parts.find((p) => p.name === w)!;
        assert.equal(part.translation[2] > 0, w.includes('front'), `${v.id} ${w} is on the right axle`);
        assert.equal(part.translation[0] > 0, w.endsWith('left'), `${v.id} ${w}: +x is left`);
      }
      for (const prims of data.meshes) {
        for (const p of prims) {
          const n = p.position.length / 3;
          assert.equal(p.normal.length, n * 3);
          assert.equal(p.color.length, n * 3);
          assert.ok(p.color.every((c) => c >= 0 && c <= 1));
          assert.ok(p.index.every((i) => i < n));
        }
      }
    }
  });

  it('refuses a damaged file instead of drawing garbage', () => {
    const bytes = decodeBase64(CAR_MESHES.aurora_gt!.glb);
    assert.throws(() => readCarGlb(bytes.subarray(0, 100)));
    const bad = bytes.slice();
    bad[0] = 0;
    assert.throws(() => readCarGlb(bad), /not a GLB/);
  });
});
