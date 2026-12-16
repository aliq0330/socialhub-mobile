import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { IDLE_CLIP, avatarClip, isAvatarClip } from '../engine/animations.ts';
import { AVATAR_HEIGHT_CM, CREATOR_CONFIG_MAX_BYTES, createDefaultCreatorConfig, creatorConfigBytes, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import { AVATAR_CLIPS, CREATOR_SCHEMA_VERSION, SEXES } from '../engine/types.ts';
import { demoCreatorConfig } from '../demo.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const AVATARS = join(ROOT, 'assets', 'avatars');

/** The JSON part and the binary part of a GLB file. */
function glb(file: string): { doc: Record<string, unknown> & { nodes: Array<{ name: string }>; animations?: Array<{ name: string; channels: Array<{ target: { path: string } }> }>; skins?: Array<{ joints: number[] }>; meshes?: unknown[]; images?: unknown[]; textures?: unknown[] }; bytes: number } {
  const data = readFileSync(file);
  assert.equal(data.toString('utf8', 0, 4), 'glTF');
  const jsonLength = data.readUInt32LE(12);
  return { doc: JSON.parse(data.toString('utf8', 20, 20 + jsonLength)), bytes: data.length };
}

describe('the avatar config: the man or the woman and an animation', () => {
  it('a new config is schema 2 with the sex and nothing else', () => {
    const c = createDefaultCreatorConfig('female', '2026-12-16T00:00:00Z');
    assert.deepEqual(c, { schemaVersion: CREATOR_SCHEMA_VERSION, sex: 'female', updatedAt: '2026-12-16T00:00:00Z' });
    assert.equal(CREATOR_SCHEMA_VERSION, 2);
  });
  it('a config saved by the old creators (MakeHuman, stylized) opens as its sex; the old settings are dropped', () => {
    const old = {
      schemaVersion: 1,
      sex: 'female',
      baseModel: { modelId: 'mh_adult_female', modelVersion: 1 },
      morphs: { faceRealistic: 1, nose: 0.3 },
      heightCm: 171,
      appearance: { skinTexture: 'young_african_female' },
      clothing: { top: 'top_tank' },
      stylized: { v: 1, skin: 'tan', worn: { top: 'tee' }, dance: 'macarena' },
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const c = normalizeCreatorConfig(old);
    assert.deepEqual(c, { schemaVersion: 2, sex: 'female', updatedAt: '2026-12-01T00:00:00Z' });
    assert.deepEqual(Object.keys(serializeCreatorConfig(c)).sort(), ['schemaVersion', 'sex', 'updatedAt']);
  });
  it('damaged input becomes a valid config; an unknown animation is dropped, a known one kept', () => {
    for (const bad of [null, undefined, 42, 'x', [], { sex: 'robot' }, { sex: 7 }]) {
      const c = normalizeCreatorConfig(bad);
      assert.ok(SEXES.includes(c.sex));
      assert.equal(c.schemaVersion, 2);
      assert.equal(typeof c.updatedAt, 'string');
    }
    assert.equal(normalizeCreatorConfig({ sex: 'male', animation: 'macarena' }).animation, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'male', animation: 'Fall1' }).animation, 'Fall1');
    assert.equal(normalizeCreatorConfig({ sex: 'male', animation: 'Walking' }).animation, 'Walking');
  });
  it('the stored document is tiny and fits the database check (schemaVersion 1-3 digits, sex, 20000 bytes)', () => {
    for (const sex of SEXES) {
      const doc = serializeCreatorConfig({ ...createDefaultCreatorConfig(sex), animation: 'Sit_and_Drink' });
      assert.match(String(doc.schemaVersion), /^[0-9]{1,3}$/);
      assert.ok(['male', 'female'].includes(String(doc.sex)));
      assert.ok(creatorConfigBytes(createDefaultCreatorConfig(sex)) < 200);
      assert.ok(CREATOR_CONFIG_MAX_BYTES <= 20000);
    }
  });
  it('compares avatars by sex and animation, not by the time of saving', () => {
    const a = createDefaultCreatorConfig('male', 'a');
    assert.ok(creatorConfigsEqual(a, createDefaultCreatorConfig('male', 'b')));
    assert.ok(!creatorConfigsEqual(a, createDefaultCreatorConfig('female', 'a')));
    assert.ok(!creatorConfigsEqual(a, { ...a, animation: 'Fall1' }));
    assert.ok(creatorConfigsEqual(a, { ...a, animation: IDLE_CLIP }));
  });
  it('the avatar plays its chosen animation, else the idle clip', () => {
    assert.equal(avatarClip({}), IDLE_CLIP);
    assert.equal(avatarClip({ animation: 'Cheer_with_Both_Hands_1' }), 'Cheer_with_Both_Hands_1');
    assert.ok(isAvatarClip(IDLE_CLIP));
    assert.ok(!isAvatarClip('Idle'));
  });
  it('heights are fixed per sex and the demo players are the man or the woman, the same every time', () => {
    assert.ok(AVATAR_HEIGHT_CM.male > AVATAR_HEIGHT_CM.female);
    assert.equal(demoCreatorConfig('bot-1'), demoCreatorConfig('bot-1'));
    const sexes = new Set(Array.from({ length: 30 }, (_, i) => demoCreatorConfig(`bot-${i}`).sex));
    assert.deepEqual([...sexes].sort(), ['female', 'male']);
  });
});

describe('texts: every animation has English and Turkish text', () => {
  it('clips and sexes', () => {
    for (const clip of AVATAR_CLIPS) {
      assert.ok(rawMessage('en', `avatarCreator.clip.${clip}`), `en missing: ${clip}`);
      assert.ok(rawMessage('tr', `avatarCreator.clip.${clip}`), `tr missing: ${clip}`);
    }
    for (const sex of SEXES) {
      assert.ok(rawMessage('en', `avatarCreator.sex.${sex}`));
      assert.ok(rawMessage('tr', `avatarCreator.sex.${sex}`));
    }
  });
});

describe('the avatar files (assets/avatars)', () => {
  const files = ['male.glb', 'female.glb', 'clips.glb', 'male_base.jpg', 'male_normal.jpg', 'male_mr.jpg', 'female_base.jpg', 'female_normal.jpg', 'female_mr.jpg', 'info.json'];
  it('are all there, and a phone can carry them (the whole folder stays under 6 MB)', () => {
    for (const f of files) assert.ok(existsSync(join(AVATARS, f)), f);
    const total = readdirSync(AVATARS).reduce((sum, f) => sum + statSync(join(AVATARS, f)).size, 0);
    assert.ok(total < 6 * 1024 * 1024, `${total} bytes`);
  });
  it('each body is one skinned mesh on the 52-joint Mixamo skeleton, without pictures or animations inside (React Native cannot decode them)', () => {
    for (const sex of SEXES) {
      const { doc } = glb(join(AVATARS, `${sex}.glb`));
      assert.equal(doc.meshes?.length, 1, sex);
      assert.equal(doc.skins?.length, 1, sex);
      assert.equal(doc.skins![0]!.joints.length, 52, sex);
      assert.ok(!doc.images?.length && !doc.textures?.length, `${sex}: pictures must be separate files`);
      assert.ok(!doc.animations?.length, `${sex}: clips live in clips.glb`);
      const names = doc.skins![0]!.joints.map((j) => doc.nodes[j]!.name);
      assert.ok(names.includes('mixamorig:Hips') && names.includes('mixamorig:Head') && names.includes('mixamorig:LeftToeBase'), sex);
    }
  });
  it('clips.glb has every clip of AVATAR_CLIPS, the woman\'s own walking and running, and only rotations plus the hips\' translation', () => {
    const { doc } = glb(join(AVATARS, 'clips.glb'));
    const names = new Set(doc.animations!.map((a) => a.name));
    for (const clip of AVATAR_CLIPS) assert.ok(names.has(clip), clip);
    assert.ok(names.has('Walking.f') && names.has('Running.f'));
    assert.equal(names.size, AVATAR_CLIPS.length + 2);
    for (const a of doc.animations!) for (const ch of a.channels) assert.ok(ch.target.path === 'rotation' || ch.target.path === 'translation', `${a.name}: ${ch.target.path}`);
    assert.ok(!doc.meshes?.length && !doc.skins?.length);
  });
  it('the skeleton of clips.glb is the skeleton of both bodies (clips are found by node name)', () => {
    const clips = glb(join(AVATARS, 'clips.glb')).doc;
    for (const sex of SEXES) {
      const body = glb(join(AVATARS, `${sex}.glb`)).doc;
      assert.deepEqual(body.nodes.map((n) => n.name), clips.nodes.map((n) => n.name), sex);
    }
  });
  it('build info matches: both models were exported 1.9 m tall, with 52 joints', () => {
    const info = JSON.parse(readFileSync(join(AVATARS, 'info.json'), 'utf8')) as Record<string, { height: number; joints: number }>;
    for (const sex of SEXES) {
      assert.equal(info[sex]!.height, 1.9);
      assert.equal(info[sex]!.joints, 52);
    }
  });
});

describe('the old models and animations are gone', () => {
  it('no avatar-creator, avatar-stylized or characters assets remain', () => {
    for (const dir of ['avatar-creator', 'avatar-stylized', 'characters']) assert.ok(!existsSync(join(ROOT, 'assets', dir)), dir);
  });
  it('the only GLB files under assets/ are the three of the avatars', () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.glb')) found.push(p.slice(ROOT.length + 1));
      }
    };
    walk(join(ROOT, 'assets'));
    assert.deepEqual(found.sort(), ['assets/avatars/clips.glb', 'assets/avatars/female.glb', 'assets/avatars/male.glb']);
  });
});
