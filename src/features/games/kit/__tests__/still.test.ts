import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';

import { createCrowd } from '../stage/crowd.ts';
import { plainMaterial } from '../stage/plain.ts';
import { joinStill, swarm } from '../stage/still.ts';

const box = () => new THREE.BoxGeometry(1, 1, 1);
const at = (m: THREE.Material, x: number) => { const b = new THREE.Mesh(box(), m); b.position.x = x; return b; };
const meshes = (o: THREE.Object3D) => { const l: THREE.Mesh[] = []; o.traverse((x) => { if ((x as THREE.Mesh).isMesh) l.push(x as THREE.Mesh); }); return l; };

describe('joining what stands still (docs/GAME-PERFORMANCE.md)', () => {
  it('things that differ only in colour become one, at their own places', () => {
    const root = new THREE.Group();
    const inner = new THREE.Group();
    inner.position.y = 5;
    inner.add(at(new THREE.MeshStandardMaterial({ color: '#00ff00' }), 3));
    root.add(at(new THREE.MeshStandardMaterial({ color: '#ff0000' }), -3), inner);
    joinStill(root);
    const [one, ...rest] = meshes(root);
    assert.equal(rest.length, 0);
    one!.geometry.computeBoundingBox();
    assert.deepEqual(one!.geometry.boundingBox!.min.toArray(), [-3.5, -0.5, -0.5]);
    assert.deepEqual(one!.geometry.boundingBox!.max.toArray(), [3.5, 5.5, 0.5]);
    const c = one!.geometry.attributes.color!;
    assert.deepEqual([c.getX(0), c.getY(0), c.getX(c.count - 1), c.getY(c.count - 1)], [1, 0, 0, 1]);
    assert.equal((one!.material as THREE.MeshStandardMaterial).vertexColors, true);
  });
  it('one material shared by several things stays that very material: the game may go on changing it', () => {
    const root = new THREE.Group();
    const glow = new THREE.MeshBasicMaterial({ color: '#336699', transparent: true });
    root.add(at(glow, 0), at(glow, 2));
    joinStill(root, [glow]);
    assert.equal(meshes(root).length, 1);
    assert.equal(meshes(root)[0]!.material, glow);
  });
  it('leaves alone what moves, what is hidden, named, or of another kind', () => {
    const root = new THREE.Group();
    const m = new THREE.MeshStandardMaterial();
    const [moves, hidden, named] = [at(m, 1), at(m, 2), at(m, 3)];
    hidden.visible = false;
    named.name = 'ball';
    root.add(moves, hidden, named, at(m, 4), at(m, 5), at(new THREE.MeshBasicMaterial(), 6), at(new THREE.MeshStandardMaterial({ roughness: 0.1 }), 7));
    joinStill(root, [moves]);
    for (const x of [moves, hidden, named]) assert.equal(x.parent, root);
    assert.equal(meshes(root).length, 6);
  });
  it('a mirrored thing keeps its outside outside', () => {
    const root = new THREE.Group();
    const m = new THREE.MeshStandardMaterial();
    const mirrored = at(m, 0);
    mirrored.scale.x = -1;
    root.add(mirrored, at(m, 9));
    joinStill(root);
    const g = meshes(root)[0]!.geometry;
    const [p, n, i] = [g.attributes.position!, g.attributes.normal!, g.index!];
    const [a, b, c, k] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    for (let t = 0; t < i.count; t += 3) {
      a.fromBufferAttribute(p, i.getX(t)); b.fromBufferAttribute(p, i.getX(t + 1)); c.fromBufferAttribute(p, i.getX(t + 2));
      k.fromBufferAttribute(n, i.getX(t));
      assert.ok(b.sub(a).cross(c.sub(a)).dot(k) > 0);
    }
  });
});

describe('swarms and crowds send only what changed', () => {
  it('a swarm draws and sends its living ones only', () => {
    const mesh = new THREE.InstancedMesh(box(), new THREE.MeshBasicMaterial(), 50);
    const s = swarm(mesh, new THREE.Object3D());
    s.begin(); s.add(1, 2, 3, 0.5, 1, 0, 0); s.add(4, 5, 6, 2, 0, 1, 0); s.end();
    assert.equal(mesh.count, 2);
    assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 32 }]);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(1, m);
    assert.deepEqual([m.elements[0], ...m.elements.slice(12)], [2, 4, 5, 6, 1]);
    s.begin(); s.end();
    assert.equal(mesh.count, 0);
    s.begin(); for (let i = 0; i < 80; i += 1) s.add(0, 0, 0, 1, 1, 1, 1); s.end();
    assert.equal(mesh.count, 50);
  });
  it('a crowd keeps its places and only goes up and down; quiet, it is worked out 20 times a second', () => {
    const [bodies, heads] = [0, 1].map(() => new THREE.InstancedMesh(box(), new THREE.MeshBasicMaterial(), 1)) as [THREE.InstancedMesh, THREE.InstancedMesh];
    const crowd = createCrowd(bodies, heads, [{ x: 3, y: 1, z: 4, s: 2, phase: 0 }], 0.5, 0.4);
    const place = (m: THREE.InstancedMesh) => [...m.instanceMatrix.array.slice(12, 15)].map((v) => Math.round(v * 100) / 100);
    assert.deepEqual([place(bodies), place(heads)], [[3, 2, 4], [3, 2.8, 4]]);
    crowd.step(0.016, Math.PI / 2, 1, 1, true);
    assert.deepEqual([place(bodies), place(heads)], [[3, 3, 4], [3, 3.8, 4]]);
    crowd.step(0.016, 0, 1, 1, false);
    const version = bodies.instanceMatrix.version;
    crowd.step(0.016, 1, 1, 1, false);
    assert.equal(bodies.instanceMatrix.version, version);
  });
});

describe('simple materials for old phones', () => {
  it('changes the material in place, dull or polished', () => {
    const [dull, shiny] = [new THREE.MeshPhysicalMaterial({ color: '#805020', roughness: 0.9, clearcoat: 1 }), new THREE.MeshStandardMaterial({ roughness: 0.2 })];
    assert.ok(plainMaterial(dull) && plainMaterial(shiny));
    assert.equal(dull.type, 'MeshLambertMaterial');
    assert.equal(shiny.type, 'MeshPhongMaterial');
    assert.equal(dull.color.getHexString(), '805020');
    assert.equal(plainMaterial(dull), false);
  });
  it('leaves the avatars as they are: their shader is written into the full material', () => {
    const skin = new THREE.MeshStandardMaterial();
    skin.customProgramCacheKey = () => 'avatar-body';
    assert.equal(plainMaterial(skin), false);
    assert.equal(skin.type, 'MeshStandardMaterial');
  });
});
