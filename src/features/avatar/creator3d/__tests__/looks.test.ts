import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { createDefaultCreatorConfig, normalizeCreatorConfig } from '../engine/config.ts';
import { createFaceMover, expressionOf } from '../engine/expression.ts';
import { HAIR_BROWS, HAIR_COLOR_IDS, HAIR_COLORS } from '../engine/hairColor.ts';
import { PAINTED, skinFactor, SKIN_TONE_IDS, SKIN_TONES } from '../engine/skin.ts';
import { starterConfig, STARTER_FACES } from '../engine/starterLook.ts';
import { AVATAR_CLIPS } from '../engine/types.ts';
import { straighten } from '../runtime/posture.ts';

const light = (hex: string) => [1, 3, 5].reduce((s, i, n) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][n]!, 0);

describe('colours of skin and hair', () => {
  it('the tones run from light to dark, and the skin as painted stays as painted', () => {
    const tones = SKIN_TONE_IDS.map((id) => light(SKIN_TONES[id]));
    assert.deepEqual(tones, [...tones].sort((a, b) => b - a));
    assert.deepEqual(skinFactor(undefined), [1, 1, 1]);
    for (const id of SKIN_TONE_IDS) for (const f of skinFactor(id)) assert.ok(f > 0.02 && f < 2.3, `${id} ${f}`);
    // the paint times the factor is the tone
    const [r] = skinFactor('brown');
    const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    assert.ok(Math.abs(linear(parseInt(PAINTED.slice(1, 3), 16) / 255) * r - linear(parseInt(SKIN_TONES.brown.slice(1, 3), 16) / 255)) < 1e-6);
  });

  it('hair is darker at the root than at the tips and has brows to match', () => {
    for (const id of HAIR_COLOR_IDS) {
      const [root, tip] = HAIR_COLORS[id];
      assert.ok(light(root) < light(tip), id);
      assert.match(HAIR_BROWS[id], /^#[0-9a-f]{6}$/);
    }
  });

  it('both are kept in the document, and what is not a colour is dropped', () => {
    const c = normalizeCreatorConfig({ ...createDefaultCreatorConfig('female'), skinTone: 'olive', hairColor: 'copper' });
    assert.equal(c.skinTone, 'olive');
    assert.equal(c.hairColor, 'copper');
    const bad = normalizeCreatorConfig({ ...createDefaultCreatorConfig('female'), skinTone: 'plaid', hairColor: 'toString' } as never);
    assert.equal(bad.skinTone, undefined);
    assert.equal(bad.hairColor, undefined);
  });
});

describe('the face of a movement', () => {
  it('stays inside its ranges in every clip, for both bodies, talking or not', () => {
    for (const clip of [...AVATAR_CLIPS, 'nothing']) {
      for (const sex of ['male', 'female'] as const) {
        for (const talking of [false, true]) {
          for (let time = 0; time < 3; time += 0.13) {
            const e = expressionOf(clip, sex, time, talking);
            assert.ok(e.open >= 0 && e.open <= 1 && Math.abs(e.smile) <= 1 && Math.abs(e.brows) <= 1 && Math.abs(e.worry) <= 1 && e.lids >= 0 && e.lids <= 1, clip);
          }
        }
      }
    }
    assert.ok(expressionOf('Laugh', 'male', 0).smile > 0.5);
    assert.ok(expressionOf('Cry', 'male', 0).smile < 0);
  });

  it('a mouth moves while somebody talks, and a face glides instead of jumping', () => {
    const open = [0, 0.1, 0.2, 0.3].map((t) => expressionOf('Idle', 'male', t, true).open);
    assert.ok(new Set(open).size > 2);
    const move = createFaceMover();
    const want = expressionOf('Laugh', 'female', 0);
    const first = { ...move(want, 1 / 60) };
    assert.ok(first.smile < want.smile * 0.7);
    for (let i = 0; i < 120; i += 1) move(want, 1 / 60);
    assert.ok(Math.abs(move(want, 1 / 60).smile - want.smile) < 0.01);
  });
});

describe('the first avatar of an account', () => {
  it('has one of the friendly faces, always the same for one account, and not one for all', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const c = starterConfig(`account-${i}`);
      assert.ok(STARTER_FACES[c.sex].includes(c.faceId ?? null));
      const again = starterConfig(`account-${i}`);
      assert.deepEqual({ ...c, updatedAt: '' }, { ...again, updatedAt: '' });
      seen.add(`${c.sex}:${c.faceId ?? ''}`);
    }
    assert.equal(seen.size, STARTER_FACES.female.length + STARTER_FACES.male.length);
  });
});

describe('how the man stands', () => {
  const figure = () => {
    const scene = new THREE.Group();
    const chest = new THREE.Bone();
    const add = (name: string, parent: THREE.Object3D) => {
      const b = new THREE.Bone();
      b.name = name;
      parent.add(b);
      return b;
    };
    scene.add(chest);
    for (const side of ['Left', 'Right']) add(`mixamorig${side}ForeArm`, add(`mixamorig${side}Arm`, add(`mixamorig${side}Shoulder`, chest)));
    add('mixamorigHead', add('mixamorigNeck', chest));
    const names: string[] = [];
    scene.traverse((o) => void (o.name && names.push(o.name)));
    const clip = (name: string) => new THREE.AnimationClip(name, 1, names.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])));
    return { scene, clips: new Map(['Idle', 'Wave'].map((n) => [n, clip(n)] as const)) };
  };
  const moved = (clip: THREE.AnimationClip) => clip.tracks.filter((t) => Math.abs(t.values[3]! - 1) > 1e-6).map((t) => t.name.replace(/^mixamorig|\.quaternion$/g, '')).sort();

  it('shoulders, arms, neck and head turn in the clips in which the arms hang; elbows and other clips stay', () => {
    const { scene, clips } = figure();
    straighten(scene, clips);
    assert.deepEqual(moved(clips.get('Idle')!), ['Head', 'LeftArm', 'LeftShoulder', 'Neck', 'RightArm', 'RightShoulder']);
    assert.deepEqual(moved(clips.get('Wave')!), []);
    for (const t of clips.get('Idle')!.tracks) assert.ok(Math.abs(Math.hypot(...t.values.slice(0, 4)) - 1) < 1e-5); // still a turn
  });
});
