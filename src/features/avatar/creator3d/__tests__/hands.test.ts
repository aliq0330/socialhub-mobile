import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { SEXES } from '../engine/types.ts';

const AVATARS = join(import.meta.dirname, '..', '..', '..', '..', '..', 'assets', 'avatars');
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;

interface Doc {
  nodes: Array<{ name: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }>;
  accessors: Array<{ bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }>;
  bufferViews: Array<{ byteOffset?: number; byteLength: number }>;
  animations?: Array<{ name: string; channels: Array<{ sampler: number; target: { node: number; path: string } }>; samplers: Array<{ input: number; output: number }> }>;
}

function open(file: string) {
  const data = readFileSync(file);
  const length = data.readUInt32LE(12);
  const doc = JSON.parse(data.toString('utf8', 20, 20 + length)) as Doc;
  const start = 28 + length;
  const read = (n: number): number[] => {
    const a = doc.accessors[n]!;
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]!;
    const at = start + (doc.bufferViews[a.bufferView]!.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out: number[] = [];
    for (let i = 0; i < a.count * size; i += 1) out.push(a.componentType === 5126 ? data.readFloatLE(at + i * 4) : a.componentType === 5122 ? data.readInt16LE(at + i * 2) / 32767 : data.readInt8(at + i) / 127);
    return out;
  };
  return { doc, read };
}

/** The skeleton at rest, by joint name without the "mixamorig:". */
function skeleton(doc: Doc): Map<string, THREE.Object3D> {
  const all = doc.nodes.map((n) => {
    const o = new THREE.Object3D();
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation as [number, number, number, number]);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  doc.nodes.forEach((n, i) => n.children?.forEach((c) => all[i]!.add(all[c]!)));
  for (const o of all) if (!o.parent) o.updateMatrixWorld(true);
  return new Map(doc.nodes.map((n, i) => [n.name.split(':').at(-1)!, all[i]!]));
}

describe('the hands of the two bodies (tools/avatars/body/hands.py)', () => {
  const at = (bones: Map<string, THREE.Object3D>, name: string) => bones.get(name)!.getWorldPosition(new THREE.Vector3());
  for (const sex of SEXES) {
    const bones = skeleton(open(join(AVATARS, `${sex}.glb`)).doc);
    it(`${sex}: a hand is in proportion with the forearm, and its fingers are as long as fingers are to each other`, () => {
      for (const side of ['Left', 'Right']) {
        const p = (n: string) => at(bones, side + n);
        const arm = p('ForeArm').distanceTo(p('Hand'));
        const long = (f: string) => p(`Hand${f}1`).distanceTo(p(`Hand${f}2`)) + p(`Hand${f}2`).distanceTo(p(`Hand${f}3`));
        const reach = p('Hand').distanceTo(p('HandMiddle3'));
        // the wrist to the last joint of the middle finger is about six tenths of the forearm on people; the first hands of the app had more than seven
        assert.ok(reach / arm > 0.45 && reach / arm < 0.7, `${side}: ${(reach / arm).toFixed(2)} of the forearm`);
        assert.ok(long('Middle') >= long('Index') && long('Middle') >= long('Ring') && long('Ring') > long('Pinky'), side);
      }
    });
  }
  it('both bodies hold their fingers with the same turns at rest, so one clip bends both the same way', () => {
    const [man, woman] = SEXES.map((s) => skeleton(open(join(AVATARS, `${s}.glb`)).doc));
    for (const side of ['Left', 'Right']) for (const f of FINGERS) for (const k of [1, 2, 3]) {
      const n = `${side}Hand${f}${k}`;
      assert.ok(man!.get(n)!.quaternion.angleTo(woman!.get(n)!.quaternion) < 0.01, n);
    }
  });
});

describe('the fingers in every clip (tools/avatars/body/fingers.py)', () => {
  for (const file of ['clips.glb', 'pairs.glb', 'staff.glb']) it(`${file}: no joint of a finger bends further than a finger can`, () => {
    const { doc, read } = open(join(AVATARS, file));
    const rest = doc.nodes.map((n) => new THREE.Quaternion().fromArray((n.rotation ?? [0, 0, 0, 1]) as [number, number, number, number]));
    let joints = 0;
    for (const a of doc.animations!) for (const ch of a.channels) {
      const name = doc.nodes[ch.target.node]!.name;
      if (ch.target.path !== 'rotation' || !/Hand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(name)) continue;
      joints += 1;
      const q = read(a.samplers[ch.sampler]!.output);
      for (let i = 0; i < q.length; i += 4) {
        const turn = THREE.MathUtils.radToDeg(rest[ch.target.node]!.angleTo(new THREE.Quaternion(q[i], q[i + 1], q[i + 2], q[i + 3]).normalize()));
        assert.ok(turn < 115, `${a.name} ${name}: ${turn.toFixed(0)} degrees`);
      }
    }
    assert.ok(joints > 100, `${joints} finger tracks`);
  });
});
