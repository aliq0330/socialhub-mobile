import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';

import { sendPictures } from '../sendPictures.ts';

/** As expo-gl reads it on a phone: an ordinary texture that carries the mark of a data texture. */
function onPhone(): THREE.Texture {
  const t = new THREE.Texture();
  (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
  (t as unknown as { image: unknown }).image = { data: { localUri: 'file:///x.jpg' }, width: 8, height: 8 };
  return t;
}
function person() {
  const [map, normalMap, mask] = [onPhone(), onPhone(), onPhone()];
  const head = new THREE.MeshStandardMaterial({ map });
  head.userData.pictures = [map, mask];
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BufferGeometry(), head), new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map, normalMap })));
  return { root, pictures: [map, normalMap, mask] };
}
function chip() {
  const log: string[] = [];
  const sent: unknown[] = [];
  const programs: object[] = [];
  const renderer = {
    info: { programs },
    properties: { get: () => ({ currentProgram: { getUniforms: () => log.push('made') } }) },
    initTexture: (t: unknown) => { sent.push(t); log.push('picture'); },
    compile: () => { programs.push({}); log.push('shader'); },
  } as unknown as THREE.WebGLRenderer;
  return { renderer, log, sent, pause: async () => { log.push('|'); } };
}

describe('somebody new is no stop', () => {
  it('on a phone too every picture of a figure goes to the chip, those of its shaders as well, one with every picture of the view', async () => {
    const { root, pictures } = person();
    const c = chip();
    await sendPictures(c.renderer, root, { go: () => true, pause: c.pause });
    assert.deepEqual(new Set(c.sent), new Set(pictures));
    assert.equal(c.log.join(' '), 'picture | picture | picture |');
  });
  it('then its shaders, one at a time', async () => {
    const c = chip();
    await sendPictures(c.renderer, person().root, { go: () => true, pause: c.pause, place: { scene: new THREE.Scene(), camera: new THREE.Camera() } });
    assert.equal(c.log.slice(6).join(' '), 'shader made | shader made |');
  });
  it('stops when nobody wants it any more', async () => {
    const c = chip();
    let left = 1;
    await sendPictures(c.renderer, person().root, { go: () => left-- > 0, pause: c.pause });
    assert.equal(c.sent.length, 1);
  });
});
