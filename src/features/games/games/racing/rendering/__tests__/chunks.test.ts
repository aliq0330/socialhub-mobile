import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as T from 'three';

import { chunkedInstances, PROP_CELLS } from '../chunks.ts';

describe('prop chunks (phase 7: frustum culling per chunk)', () => {
  const box = { minx: 0, maxx: 300, minz: 0, maxz: 300 };
  const at = (x: number, z: number) => new T.Matrix4().makeTranslation(x, 0, z);

  it('keeps every instance once, in at most cells² meshes, each with a bounding sphere around its own instances', () => {
    const list: T.Matrix4[] = [];
    for (let k = 0; k < 500; k += 1) list.push(at((k * 37) % 300, (k * 91) % 300));
    const geo = new T.BoxGeometry(1, 1, 1);
    const mat = new T.MeshBasicMaterial();
    const meshes = chunkedInstances(geo, mat, list, box, PROP_CELLS);
    assert.ok(meshes.length <= PROP_CELLS * PROP_CELLS && meshes.length > 1);
    assert.equal(meshes.reduce((n, m) => n + m.count, 0), list.length);
    for (const m of meshes) {
      assert.equal(m.geometry, geo, 'geometry is shared');
      assert.equal(m.material, mat, 'material is shared');
      assert.ok(m.boundingSphere && m.boundingSphere.radius < 300, 'a chunk is smaller than the whole box');
    }
  });

  it('makes no mesh for empty cells and clamps instances outside the box', () => {
    const meshes = chunkedInstances(new T.BoxGeometry(), new T.MeshBasicMaterial(), [at(10, 10), at(-50, -50), at(999, 999)], box, 3);
    assert.equal(meshes.length, 2);
    assert.equal(meshes.reduce((n, m) => n + m.count, 0), 3);
    assert.deepEqual(chunkedInstances(new T.BoxGeometry(), new T.MeshBasicMaterial(), [], box, 3), []);
  });
});
