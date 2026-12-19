import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { withoutClothes, wornClothes } from '../engine/clothes.ts';
import { createDefaultCreatorConfig, creatorConfigBytes, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import { WING_IDS } from '../engine/types.ts';
import { WINGS, WING_PLACEMENT, isWingId, wingMotionFor, wingPose } from '../engine/wings.ts';
import { attachWings } from '../runtime/wings.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const AVATARS = join(ROOT, 'assets', 'avatars');
const WING_DIR = join(AVATARS, 'wings');

function parse(file: string): Promise<GLTF> {
  const data = readFileSync(file);
  const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  return new Promise((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

function jsonOf(file: string): { nodes: Array<{ name: string }>; skins: Array<{ joints: number[] }>; meshes: unknown[]; images?: unknown[]; textures?: unknown[]; animations?: unknown[]; accessors: Array<{ count: number }> } {
  const data = readFileSync(file);
  assert.equal(data.toString('utf8', 0, 4), 'glTF');
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
}

describe('the wings in the avatar config', () => {
  it('the registry lists every id once', () => {
    assert.deepEqual(WINGS.map((w) => w.id).sort(), [...WING_IDS].sort());
    assert.ok(isWingId('celestial'));
    for (const bad of ['', 'angel', 7, null, undefined, {}]) assert.ok(!isWingId(bad));
  });
  it('a config keeps known wings on either body and drops unknown ones', () => {
    for (const sex of ['male', 'female'] as const) {
      assert.equal(normalizeCreatorConfig({ sex, wings: 'celestial' }).wings, 'celestial');
      assert.equal(normalizeCreatorConfig({ sex, wings: 'angel' }).wings, undefined);
      assert.equal(normalizeCreatorConfig({ sex, wings: 3 }).wings, undefined);
    }
    assert.equal(normalizeCreatorConfig({ sex: 'male' }).wings, undefined);
  });
  it('an older document (without wings) reads as a wingless avatar and stores no wings key', () => {
    const older = normalizeCreatorConfig({ schemaVersion: 5, sex: 'female', top: 'female_top_beige_knit', updatedAt: 'a' });
    assert.equal(older.wings, undefined);
    assert.ok(!('wings' in serializeCreatorConfig(older)));
  });
  it('the wings are stored and read back; a change of wings is a change of avatar', () => {
    const base = createDefaultCreatorConfig('male', 'a');
    const winged = { ...base, wings: 'celestial' as const };
    assert.equal(serializeCreatorConfig(winged).wings, 'celestial');
    assert.deepEqual(normalizeCreatorConfig(serializeCreatorConfig(winged)), winged);
    assert.ok(creatorConfigBytes(winged) < 250);
    assert.ok(!creatorConfigsEqual(base, winged));
    assert.ok(creatorConfigsEqual(winged, { ...winged, updatedAt: 'b' }));
  });
  it('wings belong to no body and no garment slot: a change of body keeps them', () => {
    const winged = { ...createDefaultCreatorConfig('male', 'a'), top: 'male_sweater_taupe_knit' as const, wings: 'celestial' as const };
    assert.deepEqual(wornClothes(winged), ['male_sweater_taupe_knit']);
    const changed = { ...withoutClothes(winged), sex: 'female' as const };
    assert.equal(changed.wings, 'celestial');
    assert.equal(normalizeCreatorConfig(changed).wings, 'celestial');
    assert.equal(normalizeCreatorConfig(changed).top, undefined);
  });
  it('every wing has a text in both languages and the panel has its heading', () => {
    for (const id of WING_IDS) {
      assert.ok(rawMessage('en', `avatarCreator.wing.${id}`), `en missing: ${id}`);
      assert.ok(rawMessage('tr', `avatarCreator.wing.${id}`), `tr missing: ${id}`);
    }
    assert.ok(rawMessage('en', 'avatarCreator.ui.chooseWings'));
    assert.ok(rawMessage('tr', 'avatarCreator.ui.chooseWings'));
  });
});

describe('the wing motion', () => {
  it('follows the clip: running beats hard, walking softly, everything else breathes', () => {
    assert.equal(wingMotionFor('Running'), 'run');
    assert.equal(wingMotionFor('Walking'), 'walk');
    assert.equal(wingMotionFor('Walk_Backward_with_Grenade_inplace'), 'walk');
    for (const clip of ['Idle_11', 'Idle_12', 'Fall1', 'Sit_and_Drink', 'unknown', '']) assert.equal(wingMotionFor(clip), 'idle');
  });
  it('is small, bounded and strongest in a run; a run leans the wings back, rest does not', () => {
    const peak = (motion: 'idle' | 'walk' | 'run') => {
      let arm = 0;
      for (let i = 0; i < 4000; i++) arm = Math.max(arm, Math.abs(wingPose(motion, i / 100).arm));
      return arm;
    };
    assert.ok(peak('idle') < peak('walk') && peak('walk') < peak('run'));
    assert.ok(peak('run') <= (WING_PLACEMENT.swingDeg * Math.PI) / 180 * 0.2 + 1e-9);
    for (let i = 0; i < 100; i++) {
      assert.equal(wingPose('idle', i / 7).lean, 0);
      assert.ok(wingPose('run', i / 7).lean < -0.4);
      assert.ok(wingPose('walk', i / 7).lean < 0);
    }
  });
});

describe('the wing files (assets/avatars/wings)', () => {
  it('are exactly the mesh, its three pictures and the build record of each registered wing', () => {
    const expected = WING_IDS.flatMap((id) => [`${id}.glb`, `${id}.json`, `${id}_base.jpg`, `${id}_mr.jpg`, `${id}_normal.jpg`]).sort();
    assert.deepEqual(readdirSync(WING_DIR).sort(), expected);
    const assets = readFileSync(join(import.meta.dirname, '..', 'runtime', 'avatarAssets.ts'), 'utf8');
    for (const id of WING_IDS) {
      for (const f of [`${id}.glb`, `${id}_base.jpg`, `${id}_normal.jpg`, `${id}_mr.jpg`]) assert.ok(assets.includes(`wings/${f}`), `${f} is not required in avatarAssets.ts`);
    }
  });
  it('each is one skinned mesh on its own small rig, without pictures or animations inside, and light enough for a phone', () => {
    for (const id of WING_IDS) {
      const file = join(WING_DIR, `${id}.glb`);
      const doc = jsonOf(file);
      assert.equal(doc.meshes.length, 1);
      assert.equal(doc.skins.length, 1);
      assert.ok(!doc.images?.length && !doc.textures?.length, 'a picture inside the GLB cannot be decoded by React Native');
      assert.ok(!doc.animations?.length);
      assert.ok(doc.skins[0]!.joints.length <= 30);
      assert.ok(readFileSync(file).length < 1_000_000);
      const info = JSON.parse(readFileSync(join(WING_DIR, `${id}.json`), 'utf8')) as { triangles: number; scale: number; offset: number[]; arms: string[]; joints: number };
      assert.ok(info.triangles <= 12000, `${info.triangles} triangles`);
      assert.equal(info.joints, doc.skins[0]!.joints.length);
      // the record and the code agree on the fitted placement and the bones the flutter bends
      assert.equal(info.scale, WING_PLACEMENT.scale);
      assert.deepEqual(info.offset, [WING_PLACEMENT.offset.x, WING_PLACEMENT.offset.y, WING_PLACEMENT.offset.z]);
      assert.deepEqual(info.arms, [...WING_PLACEMENT.arms]);
      const names = doc.nodes.map((n) => n.name);
      for (const arm of WING_PLACEMENT.arms) assert.ok(names.includes(arm), `no bone ${arm}`);
      // no node can be mistaken for one of the body's (the animation mixer finds nodes by name)
      assert.ok(names.every((n) => n.startsWith('Wing_')), 'every node is prefixed');
      const body = new Set(jsonOf(join(AVATARS, 'male.glb')).nodes.map((n) => n.name));
      for (const n of names) assert.ok(!body.has(n), `${n} is also a node of the body`);
      for (const kind of ['base', 'normal', 'mr']) assert.ok(existsSync(join(WING_DIR, `${id}_${kind}.jpg`)));
    }
  });
});

describe('the wings on a body (runtime/wings.ts, run in Three.js without a screen)', () => {
  const maps = { base: new THREE.Texture(), normal: new THREE.Texture(), mr: new THREE.Texture() };
  const bone = (root: THREE.Object3D, re: RegExp) => {
    let found: THREE.Object3D | null = null;
    root.traverse((n) => {
      if (!found && (n as THREE.Bone).isBone && re.test(n.name)) found = n;
    });
    assert.ok(found, String(re));
    return found as unknown as THREE.Object3D;
  };
  async function dressed(sex: 'male' | 'female') {
    const body = await parse(join(AVATARS, `${sex}.glb`));
    const wings = await parse(join(WING_DIR, 'celestial.glb'));
    const root = new THREE.Group();
    const model = body.scene;
    model.scale.setScalar((sex === 'male' ? 1.78 : 1.66) / 1.9);
    root.add(model);
    const handle = attachWings(model, wings, maps);
    assert.ok(handle, 'the wings were not attached');
    root.updateMatrixWorld(true);
    return { root, model, handle: handle! };
  }

  for (const sex of ['male', 'female'] as const) {
    it(`${sex}: the wings hang on the upper-back bone, behind the shoulders, centred, and no wider than the fitted size`, async () => {
      const { root, model, handle } = await dressed(sex);
      const spine = bone(model, /Spine2$/);
      assert.equal(handle.root.parent, spine, 'the mount is a child of the back bone');
      const left = new THREE.Vector3();
      const right = new THREE.Vector3();
      bone(model, /LeftShoulder$/).getWorldPosition(left);
      bone(model, /RightShoulder$/).getWorldPosition(right);
      const middle = left.clone().add(right).multiplyScalar(0.5);
      const box = new THREE.Box3().setFromObject(root.getObjectByName('WingPivot')!);
      const centre = box.getCenter(new THREE.Vector3());
      const unit = model.scale.x;
      // the box middle is the pivot: 12 cm (of the 1.9 m model) behind the middle of the collar bones, at their height, centred
      assert.ok(Math.abs(centre.x - middle.x) < 0.03, `x ${centre.x - middle.x}`);
      assert.ok(Math.abs(centre.y - middle.y) < 0.03, `y ${centre.y - middle.y}`);
      assert.ok(Math.abs(centre.z - (middle.z - 0.12 * unit)) < 0.03, `z ${centre.z - middle.z}`);
      const size = box.getSize(new THREE.Vector3());
      assert.ok(Math.abs(size.x - 2.8212 * WING_PLACEMENT.scale * unit) < 0.12, `width ${size.x}`);
      assert.ok(Math.abs(size.y - 1.9 * WING_PLACEMENT.scale * unit) < 0.12, `height ${size.y}`);
    });
  }

  it('the wings follow the back bone: bending the back moves them, and they stay fixed to it', async () => {
    const { root, model, handle } = await dressed('male');
    const spine = bone(model, /Spine2$/);
    const pivot = root.getObjectByName('WingPivot')!;
    const gap = () => {
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      pivot.getWorldPosition(a);
      spine.getWorldPosition(b);
      return { distance: a.distanceTo(b), at: a };
    };
    const before = gap();
    spine.rotateX(0.6);
    root.updateMatrixWorld(true);
    const after = gap();
    assert.ok(before.at.distanceTo(after.at) > 0.05, `moved ${before.at.distanceTo(after.at)}`);
    assert.ok(Math.abs(before.distance - after.distance) < 1e-6, 'the distance to the back bone changed: the wings are not fixed to it');
    assert.equal(handle.root.parent, spine);
  });

  it('the flutter bends only the two wing arms, the first one way and the second the other, and never the body', async () => {
    const { root, handle } = await dressed('female');
    const arm1 = root.getObjectByName(WING_PLACEMENT.arms[0])!;
    const arm2 = root.getObjectByName(WING_PLACEMENT.arms[1])!;
    const other = root.getObjectByName('Wing_Bone_005')!;
    const rest1 = arm1.quaternion.clone();
    const rest2 = arm2.quaternion.clone();
    const restOther = other.quaternion.clone();
    handle.setMotion('run');
    handle.update(0.157); // sin(10 * t) is near its top
    assert.ok(arm1.quaternion.angleTo(rest1) > 0.01 && arm2.quaternion.angleTo(rest2) > 0.01, 'the arms did not move');
    assert.ok(arm1.quaternion.angleTo(rest1) < 0.2, 'the swing is small');
    assert.equal(other.quaternion.angleTo(restOther), 0);
    // opposite turns around the same axis: the two deltas mirror each other
    const d1 = rest1.clone().invert().multiply(arm1.quaternion);
    const d2 = rest2.clone().invert().multiply(arm2.quaternion);
    assert.ok(Math.abs(d1.y + d2.y) < 1e-6 && Math.abs(d1.w - d2.w) < 1e-6);
    handle.setMotion('idle');
    handle.update(0);
    assert.ok(arm1.quaternion.angleTo(rest1) < 1e-6, 'rest at time 0');
  });

  it('a body without the back or collar bones is shown without wings instead of failing', async () => {
    const wings = await parse(join(WING_DIR, 'celestial.glb'));
    const bare = new THREE.Group();
    bare.add(new THREE.Bone());
    assert.equal(attachWings(bare, wings, maps), null);
  });

  it('the pictures and the geometry are released with the wings', async () => {
    const { handle } = await dressed('male');
    let disposed = false;
    let mesh: THREE.SkinnedMesh | null = null;
    handle.root.traverse((n) => {
      if ((n as THREE.SkinnedMesh).isSkinnedMesh) mesh = n as THREE.SkinnedMesh;
    });
    (mesh as unknown as THREE.SkinnedMesh).geometry.addEventListener('dispose', () => (disposed = true));
    handle.dispose();
    assert.ok(disposed);
    assert.equal(handle.root.parent, null);
  });
});
