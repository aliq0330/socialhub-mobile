import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { aimBone, makeArm, placeOf, poseArm, reach, refresh, rollOf, turnBone } from '../limbs.ts';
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

describe('a soldier that keeps its shape', () => {
  it('does not pile a turn up on a bone the clip holds still (the chest that spun around)', () => {
    const { root, bones } = arm();
    const still = bones[0].quaternion.clone();
    const q = still.toArray();
    // The clip never moves the first bone and swings the second one.
    const swing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5).toArray();
    const clip = new THREE.AnimationClip('stand', 1, [
      new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1], [...q, ...q]),
      new THREE.QuaternionKeyframeTrack('Arm.quaternion', [0, 0.5, 1], [0, 0, 0, 1, ...swing, 0, 0, 0, 1]),
    ]);
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    const rig = makeRig(root, [bones[4]]);
    const extra = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.3);
    const wanted = extra.clone().multiply(still);
    for (let i = 0; i < 400; i++) {
      rig.animate(mixer, 1 / 60);
      bones[0].quaternion.premultiply(extra);
      assert.ok(bones[0].quaternion.angleTo(wanted) < 1e-5, `picture ${i}`);
    }
  });

  it('brings the hand where it belongs and rolls the forearm along its length instead of wringing the wrist', () => {
    const root = new THREE.Group();
    const bones: Record<string, THREE.Object3D> = {};
    const add = (name: string, parent: THREE.Object3D, x: number, y = 0, z = 0) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(x, y, z);
      parent.add(b);
      bones[name] = b;
      return b;
    };
    const upper = add('LeftArm', root, 0.2, 1.4);
    const fore = add('LeftForeArm', upper, 0.28);
    add('LeftForeArmTwist1', fore, 0.08);
    add('LeftForeArmTwist2', fore, 0.17);
    const hand = add('LeftHand', fore, 0.26);
    add('LeftHandMiddle1', hand, 0.09);
    add('LeftHandThumb1', hand, 0.03, 0, 0.03);
    root.updateMatrixWorld(true);
    const a = makeArm(bones, 'Left')!;
    const target = new THREE.Vector3(0.35, 1.3, -0.35);
    const fingers = new THREE.Vector3(0.2, 0, -1).normalize();
    const palm = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 3; i++) poseArm(a, target, new THREE.Vector3(0, -1, 0), fingers, palm);
    assert.ok(placeOf(hand, new THREE.Vector3()).distanceTo(target) < 1e-3);
    Object.values(bones).forEach(refresh);
    const along = placeOf(bones.LeftHandMiddle1!, new THREE.Vector3()).sub(placeOf(hand, new THREE.Vector3())).normalize();
    assert.ok(along.dot(fingers) > 0.999);
    const [t1, t2] = [rollOf(bones.LeftForeArmTwist1!.quaternion, a.axis), rollOf(bones.LeftForeArmTwist2!.quaternion, a.axis)];
    assert.ok(Math.abs(t2 - 2 * t1) < 1e-6);
    // What is left between the last piece of forearm and the hand.
    const wrist = rollOf(hand.quaternion.clone().multiply(a.handRest.clone().invert()), a.axis);
    assert.ok(Math.abs(Math.atan2(Math.sin(wrist - t2), Math.cos(wrist - t2))) < 0.15, `${wrist} ${t2}`);
  });

  it('has the two forearm bones in every soldier and in the first-person arms', () => {
    const dir = new URL('../../../../../../../assets/nightfall/models/soldiers/', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.glb') && f !== 'clips.glb');
    assert.equal(files.length, 6);
    for (const f of files) {
      const b = readFileSync(new URL(f, dir));
      const json = b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8');
      for (const side of ['Left', 'Right']) for (const n of [1, 2]) assert.match(json, new RegExp(`${side}ForeArmTwist${n}`), `${f}: run tools/nightfall/add_twist.mjs`);
    }
  });
});
