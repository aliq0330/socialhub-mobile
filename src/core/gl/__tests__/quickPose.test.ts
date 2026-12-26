import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { asInTheWorld, quickFigure, quickPose } from '../quickPose.ts';

const read = async () => {
  const b = readFileSync(new URL('../../../../assets/avatars/bodies/male.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
  const root = new THREE.Group();
  gltf.scene.scale.setScalar(0.93);
  root.add(gltf.scene);
  let mesh: THREE.SkinnedMesh | null = null;
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh ??= o as THREE.SkinnedMesh; });
  const scene = new THREE.Scene();
  scene.add(root);
  return { scene, root, mesh: mesh as unknown as THREE.SkinnedMesh };
};
type Figure = Awaited<ReturnType<typeof read>>;

/** Where the graphics chip puts a point: the same sum as in three.js's shader, with the numbers that are sent there. */
function drawn(m: THREE.SkinnedMesh, i: number): THREE.Vector3 {
  const { skinIndex, skinWeight, position } = m.geometry.attributes as Record<string, THREE.BufferAttribute>;
  const rest = new THREE.Vector3().fromBufferAttribute(position!, i).applyMatrix4(m.bindMatrix);
  const sum = new THREE.Vector3();
  const bone = new THREE.Matrix4();
  for (let k = 0; k < 4; k += 1) sum.addScaledVector(rest.clone().applyMatrix4(bone.fromArray(m.skeleton.boneMatrices, skinIndex!.getComponent(i, k) * 16)), skinWeight!.getComponent(i, k));
  return sum.applyMatrix4(m.bindMatrixInverse).applyMatrix4(m.matrixWorld);
}
const picture = (f: Figure) => { f.scene.updateMatrixWorld(); f.mesh.skeleton.update(); };
const turn = (f: Figure, seed: number) => f.mesh.skeleton.bones.forEach((b, i) => { b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(seed + i) * 0.3, Math.cos(seed * 2 + i) * 0.2, Math.sin(seed * 3 + i) * 0.25))); });
const same = (a: Figure, b: Figure, what: string) => {
  const n = a.mesh.geometry.attributes.position!.count;
  for (let i = 0; i < n; i += 97) assert.ok(drawn(a.mesh, i).distanceTo(drawn(b.mesh, i)) < 2e-5, `${what}: point ${i}`);
};

test('a figure stands exactly where three.js would put it, turned, moved, hidden and shown again', async () => {
  const [plain, quick] = [await read(), await read()];
  const pose = quickPose(quick.root, quick.mesh);
  assert.ok(pose);
  for (let k = 0; k < 6; k += 1) {
    for (const f of [plain, quick]) {
      if (k !== 3) turn(f, k);
      f.root.position.set(k * 2.1, k * 0.4, -k);
      f.root.rotation.set(0.1 * k, k, 0.05 * k, 'YXZ');
      f.root.visible = k !== 4;
      picture(f);
    }
    if (k !== 4) same(plain, quick, `picture ${k}`);
    if (k === 0) assert.equal(pose.worked, quick.mesh.skeleton.bones.length);
    if (k === 3) assert.equal(pose.worked, 0, 'only moved as a whole: no bone is worked out');
  }
});

test('nothing goes to the graphics chip while the pose stays the same', async () => {
  const f = await read();
  quickPose(f.root, f.mesh);
  f.mesh.skeleton.computeBoneTexture();
  picture(f);
  const { boneTexture } = f.mesh.skeleton;
  const before = boneTexture!.version;
  f.root.position.x = 4;
  picture(f);
  assert.equal(boneTexture!.version, before);
  f.mesh.skeleton.bones[3]!.rotateX(0.2);
  picture(f);
  assert.equal(boneTexture!.version, before + 1);
});

test('things hung on a bone, a second skin and the question where a bone is work as before', async () => {
  const [plain, quick] = [await read(), await read()];
  quickPose(quick.root, quick.mesh);
  const both = [plain, quick].map((f) => {
    picture(f);
    const hat = new THREE.Group();
    const top = new THREE.Mesh();
    top.position.set(0, 0.2, 0.1);
    hat.add(top);
    const head = f.mesh.skeleton.bones.find((b) => /Head$/.test(b.name))!;
    head.add(hat);
    const coat = new THREE.SkinnedMesh(f.mesh.geometry, f.mesh.material);
    f.mesh.parent!.add(coat);
    coat.bind(f.mesh.skeleton, f.mesh.bindMatrix);
    turn(f, 5);
    f.root.position.set(1, 2, 3);
    f.root.rotation.y = 0.7;
    picture(f);
    return { hat: new THREE.Vector3().setFromMatrixPosition(top.matrixWorld), coat: drawn(coat, 400), hand: f.mesh.skeleton.bones.find((b) => /RightHand$/.test(b.name))!.getWorldPosition(new THREE.Vector3()), head };
  });
  const [a, b] = both as [(typeof both)[number], (typeof both)[number]];
  assert.ok(a.hat.distanceTo(b.hat) < 1e-5, 'hat');
  assert.ok(a.coat.distanceTo(b.coat) < 2e-5, 'coat');
  assert.ok(a.hand.distanceTo(b.hand) < 1e-5, 'hand');
  // three.js passes over bones that carry nothing
  assert.equal(b.head.visible, true);
  assert.equal(quick.mesh.skeleton.bones.find((x) => /LeftFoot$/.test(x.name))!.visible, false);
});

test('a place asked for with the bones of three.js (the cape) is right too', async () => {
  const [plain, quick] = [await read(), await read()];
  quickPose(quick.root, quick.mesh);
  const at = [plain, quick].map((f) => {
    turn(f, 2); f.root.position.set(3, 0, 1); picture(f);
    f.root.updateWorldMatrix(true, true);
    asInTheWorld(f.mesh);
    return f.mesh.applyBoneTransform(900, new THREE.Vector3().fromBufferAttribute(f.mesh.geometry.attributes.position as THREE.BufferAttribute, 900)).applyMatrix4(f.mesh.matrixWorld);
  });
  assert.ok(at[0]!.distanceTo(at[1]!) < 2e-5);
});

test('fingers that hang as in the skin follow the hand, and a ring on one of them too', async () => {
  const [plain, quick] = [await read(), await read()];
  quickPose(quick.root, quick.mesh);
  const at = [plain, quick].map((f) => {
    const bone = (n: RegExp) => f.mesh.skeleton.bones.find((b) => n.test(b.name))!;
    picture(f);
    bone(/RightArm$/).rotateZ(0.8); bone(/RightHand$/).rotateX(0.4);
    picture(f);
    const ring = new THREE.Mesh();
    bone(/RightHandIndex2$/).add(ring);
    bone(/RightHandMiddle2$/).rotateZ(0.5); // its own parent rests
    bone(/RightForeArm$/).rotateY(0.3);
    picture(f);
    return new THREE.Vector3().setFromMatrixPosition(ring.matrixWorld);
  });
  same(plain, quick, 'hand');
  assert.ok(at[0]!.distanceTo(at[1]!) < 1e-5);
});

test('the figures of the games that bring their own are recognised', async () => {
  for (const file of ['korebe/girl', 'korebe/boy', 'korebe/boy_low', 'hideseek/girl', 'hideseek/boy_low']) {
    const b = readFileSync(new URL(`../../../../assets/games/${file}.glb`, import.meta.url));
    const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
    const root = new THREE.Group();
    root.add(clone(gltf.scene));
    assert.ok(quickFigure(root), file);
  }
});
