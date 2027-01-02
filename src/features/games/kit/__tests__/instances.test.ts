import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { putColor, putMatrix } from '../stage/instances.ts';

describe('only what changed goes to the graphics chip', () => {
  it('sends a place that changed, and nothing for one that stands still', () => {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 3);
    const m = new THREE.Matrix4().makeTranslation(1.1, 0, 2.3);
    const before = mesh.instanceMatrix.version;
    assert.equal(putMatrix(mesh, 1, m), true);
    assert.equal(mesh.instanceMatrix.version, before + 1);
    assert.equal(putMatrix(mesh, 1, m), false);
    assert.equal(mesh.instanceMatrix.version, before + 1);
    putColor(mesh, 1, new THREE.Color(0.2, 0.3, 0.4));
    const sent = mesh.instanceColor!.version;
    putColor(mesh, 1, new THREE.Color(0.2, 0.3, 0.4));
    assert.equal(mesh.instanceColor!.version, sent);
  });
  it('is never told of a place that was written already: then nothing changes and nobody sees the thing', () => {
    // on 2027-01-02 every thing of Hangisi Sahte? was invisible for this reason: only its shadow lay on the floor
    for (const file of globSync('src/**/*.ts')) {
      const text = readFileSync(file, 'utf8');
      for (const [, mesh, rest] of text.matchAll(/([\w.]+)\.setMatrixAt\(([^;]*);/g)) {
        const at = text.indexOf(`${mesh}.setMatrixAt(${rest}`);
        assert.ok(!text.slice(at, at + 400).includes(`putMatrix(${mesh},`), `${file}: ${mesh}`);
      }
    }
  });
});
