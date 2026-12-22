import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { showingAll } from '../stage/warm.ts';

describe('stage: everything ready before the game', () => {
  it('draws hidden and far things once and puts them back as they were, also when drawing fails', () => {
    const scene = new THREE.Scene();
    const [a, b] = [new THREE.Mesh(), new THREE.Mesh()];
    a.visible = false;
    b.frustumCulled = false;
    scene.add(a, b);
    let seen = false;
    showingAll(scene, () => { seen = a.visible && !a.frustumCulled && b.visible; });
    assert.ok(seen);
    assert.throws(() => showingAll(scene, () => { throw new Error('x'); }));
    assert.deepEqual([a.visible, a.frustumCulled, b.visible, b.frustumCulled], [false, true, true, false]);
  });
});
