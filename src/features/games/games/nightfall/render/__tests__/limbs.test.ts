import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { aimBone, placeOf, reach, refresh, turnBone } from '../limbs.ts';
import { posedNow, poseEvery } from '../poseRate.ts';
import { makeRig } from '../rig.ts';

/** A small arm under a turned, moved and scaled body. */
function arm() {
  const root = new THREE.Group();
  root.position.set(3, 1, -2);
  root.rotation.y = 0.8;
  root.scale.setScalar(1.3);
  const bones = ['Spine', 'Arm', 'ForeArm', 'Hand', 'Finger'].map((name, i) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(0.02 * i, 0.3, 0.01);
    b.rotation.set(0.1 * i, -0.2, 0.15);
    return b;
  });
  bones.reduce<THREE.Object3D>((p, b) => (p.add(b), b), root);
  root.updateMatrixWorld(true);
  return { root, bones: bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone] };
}
const near = (a: THREE.Matrix4, b: THREE.Matrix4) => a.elements.forEach((x, i) => assert.ok(Math.abs(x - b.elements[i]!) < 1e-6, `${i}: ${x} ${b.elements[i]}`));

describe('bones worked out by hand', () => {
  it('turns a bone around a world axis exactly as three.js does with whole-skeleton updates', () => {
    const axis = new THREE.Vector3(0.3, 1, -0.2).normalize();
    const fast = arm();
    turnBone(fast.bones[1], axis, 0.7);
    fast.bones.slice(1).forEach(refresh);
    const slow = arm();
    const b = slow.bones[1];
    const world = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, 0.7));
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    b.updateMatrixWorld(true);
    fast.bones.forEach((x, i) => near(x.matrixWorld, slow.bones[i]!.matrixWorld));
  });

  it('reaches what is within reach, and points a bone where it is told', () => {
    const { bones } = arm();
    const [, upper, lower, end] = bones;
    const target = placeOf(upper, new THREE.Vector3()).add(new THREE.Vector3(0.3, -0.35, 0.2));
    reach(upper, lower, end, target, new THREE.Vector3(0, -1, 0));
    assert.ok(placeOf(end, new THREE.Vector3()).distanceTo(target) < 1e-4);
    const from = placeOf(end, new THREE.Vector3()).sub(placeOf(lower, new THREE.Vector3())).normalize();
    aimBone(lower, from, new THREE.Vector3(1, 0, 0));
    refresh(end);
    assert.ok(placeOf(end, new THREE.Vector3()).sub(placeOf(lower, new THREE.Vector3())).normalize().distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-5);
  });

  it('gives the same skeleton as three.js, and lets a finished pose glide along without touching a bone', () => {
    const { root, bones } = arm();
    root.scale.setScalar(1);
    const skin = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    root.add(skin);
    root.updateMatrixWorld(true);
    skin.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    const rig = makeRig(root, [bones[3]]);
    assert.deepEqual(rig.chain, bones.slice(0, 4));
    bones[2].rotation.x = 1;
    bones[4].rotation.z = 0.4;
    const pose = () => {
      rig.place();
      rig.chain.forEach(refresh);
      rig.finish();
    };
    pose();
    const expected = arm();
    expected.root.scale.setScalar(1);
    expected.bones[2].rotation.x = 1;
    expected.bones[4].rotation.z = 0.4;
    expected.root.updateMatrixWorld(true);
    bones.forEach((b, i) => near(b.matrixWorld, expected.bones[i]!.matrixWorld));
    // Where a point held by the hand ends up on the screen: model matrix × inverse at the pose × bone.
    const seen = () => new THREE.Matrix4().multiplyMatrices(skin.matrixWorld, skin.bindMatrixInverse).multiply(bones[3].matrixWorld);
    const before = seen();
    root.position.x += 0.5;
    rig.place();
    const glided = seen();
    assert.ok(Math.abs(glided.elements[12]! - before.elements[12]! - 0.5) < 1e-6);
    pose();
    near(seen(), glided);
  });
});

describe('how often a soldier is posed', () => {
  it('is every frame near by and less often far away, sooner for one who shoots', () => {
    assert.equal(poseEvery(5, false, false), 1);
    assert.equal(poseEvery(20, false, false), 2);
    assert.equal(poseEvery(20, false, true), 1);
    assert.equal(poseEvery(60, false, false), 3);
    assert.ok(poseEvery(10, true, false) > poseEvery(10, false, false));
    assert.equal(posedNow(1, 2), false);
    assert.equal(posedNow(2, 2), true);
    assert.equal(posedNow(99, 3), true);
  });
});
