import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as THREE from 'three';

import { createSight } from '../sight.ts';

test('sees who stands in front of the camera or just beside the picture, not who stands behind it', () => {
  const camera = new THREE.PerspectiveCamera(60, 0.5, 0.1, 100);
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 1, -10);
  camera.updateMatrixWorld();
  const sight = createSight();
  sight.look(camera);
  assert.ok(sight.sees(0, 0, -10));
  assert.ok(sight.sees(4.5, 0, -10), 'half beside the picture: an arm may reach into it');
  assert.ok(!sight.sees(0, 0, 8));
  assert.ok(!sight.sees(14, 0, -10));
  camera.lookAt(0, 1, 10);
  camera.updateMatrixWorld();
  sight.look(camera);
  assert.ok(sight.sees(0, 0, 8));
});
