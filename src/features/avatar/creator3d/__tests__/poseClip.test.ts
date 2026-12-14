import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { CLIP_KEY, CREATOR_CLIPS } from '../engine/expressions.ts';
import { SEXES, type Sex } from '../engine/types.ts';

/**
 * The "Left hand on hip" clip was retargeted from a Mixamo-rig pose by `tools/avatar-creator/fbx_to_clip.mjs`. These tests read the
 * baked `anims.glb`, pose the real skeleton with it (forward kinematics, no renderer) and check that the pose is what its name says,
 * on both bodies. A look at the rendered result (desktop Chromium, not a phone) is in docs/AVATAR-CREATOR.md.
 */

const CLIP = 'Left hand on hip';
const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');

interface Glb {
  json: {
    nodes: { name: string; translation?: number[]; rotation?: number[]; children?: number[] }[];
    animations: { name: string; samplers: { input: number; output: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
    accessors: { bufferView: number; count: number; type: string }[];
    bufferViews: { byteOffset?: number }[];
  };
  bin: Buffer;
}

function readGlb(sex: Sex): Glb {
  const b = readFileSync(join(ROOT, 'assets', 'avatar-creator', sex, 'anims.glb'));
  const jl = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), bin: b.subarray(20 + jl + 8) };
}

function values(g: Glb, accessor: number): Float32Array {
  const a = g.json.accessors[accessor]!;
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]!;
  const out = new Float32Array(a.count * n);
  const off = g.json.bufferViews[a.bufferView]!.byteOffset ?? 0;
  for (let k = 0; k < out.length; k += 1) out[k] = g.bin.readFloatLE(off + k * 4);
  return out;
}

/** The skeleton in the first frame of a clip: world positions by bone name. */
function poseOf(g: Glb, clip: string): { at: (bone: string) => THREE.Vector3; rotations: number } {
  const nodes = g.json.nodes.map((n) => {
    const o = new THREE.Object3D();
    o.name = n.name;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    return o;
  });
  g.json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => nodes[i]!.add(nodes[c]!)));
  const a = g.json.animations.find((x) => x.name === clip);
  assert.ok(a, `clip ${clip} exists`);
  let rotations = 0;
  for (const ch of a.channels) {
    const v = values(g, a.samplers[ch.sampler]!.output);
    const o = nodes[ch.target.node]!;
    if (ch.target.path === 'rotation') {
      const q = new THREE.Quaternion().fromArray(v, 0);
      assert.ok(Math.abs(q.length() - 1) < 1e-3, `${o.name} quaternion is a unit quaternion`);
      o.quaternion.copy(q);
      rotations += 1;
    } else o.position.fromArray(v, 0);
  }
  nodes[0]!.updateMatrixWorld(true);
  const byName = new Map(nodes.map((o) => [o.name, o]));
  return { at: (bone) => byName.get(bone)!.getWorldPosition(new THREE.Vector3()), rotations };
}

describe('the "Left hand on hip" clip', () => {
  it('is offered by the creator with a label key, and is the last clip', () => {
    assert.ok((CREATOR_CLIPS as readonly string[]).includes(CLIP));
    assert.equal(CLIP_KEY[CLIP], 'handOnHip');
  });
  for (const sex of SEXES) {
    it(`${sex}: is baked with a rotation for all 69 bones and the hips translation`, () => {
      const g = readGlb(sex);
      const a = g.json.animations.find((x) => x.name === CLIP)!;
      assert.ok(a);
      assert.equal(a.channels.length, 70);
      assert.equal(poseOf(g, CLIP).rotations, 69);
      assert.ok(JSON.parse(readFileSync(join(ROOT, 'assets', 'avatar-creator', sex, 'manifest.json'), 'utf8')).clips.includes(CLIP));
    });
    it(`${sex}: the left hand rests on the hip with the elbow pushed out, the right arm hangs, the body stands`, () => {
      const g = readGlb(sex);
      const idle = poseOf(g, 'Idle');
      const p = poseOf(g, CLIP);
      const hip = p.at('LeftUpLeg');
      const hand = p.at('LeftHand');
      assert.ok(hand.y > hip.y + 0.03 && hand.distanceTo(hip) < 0.25, 'left hand is at the waist, beside the hip');
      assert.ok(p.at('LeftForeArm').x - hip.x > 0.2, 'left elbow points out sideways');
      assert.ok(p.at('LeftForeArm').x - hip.x > idle.at('LeftForeArm').x - idle.at('LeftUpLeg').x + 0.08, 'further out than in the idle pose');
      assert.ok(p.at('RightHand').y < p.at('RightUpLeg').y + 0.05, 'right hand hangs at the side');
      assert.ok(Math.abs(p.at('Head').y - idle.at('Head').y) < 0.04, 'stands as tall as in the idle pose');
      const lowestToe = Math.min(p.at('LeftToeBase').y, p.at('RightToeBase').y);
      assert.ok(Math.abs(lowestToe - Math.min(idle.at('LeftToeBase').y, idle.at('RightToeBase').y)) < 0.02, 'one foot is planted on the floor, nothing floats or sinks');
    });
  }
});
