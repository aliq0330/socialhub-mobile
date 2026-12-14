import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { creatorConfigBytes, createStylizedConfig, normalizeCreatorConfig, serializeCreatorConfig, switchStylizedSex, withStylizedLook } from '../engine/config.ts';
import { DANCES, avatarClip, danceClip, isDanceClip, isDanceId } from '../engine/dances.ts';
import { defaultStylizedLook, normalizeStylizedLook, setDance } from '../engine/stylized.ts';
import { SEXES } from '../engine/types.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');

interface Glb {
  json: {
    nodes: { name: string }[];
    animations: { name: string; samplers: { input: number; output: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
    accessors: { bufferView: number; count: number; type: string }[];
    bufferViews: { byteOffset?: number }[];
  };
  bin: Buffer;
}

function readGlb(file: string): Glb {
  const b = readFileSync(file);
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

describe('dances: the twenty clips of the Animasyon tab', () => {
  it('twenty distinct ids, each with a clip name and English and Turkish text', () => {
    assert.equal(DANCES.length, 20);
    assert.equal(new Set(DANCES).size, 20);
    for (const id of DANCES) {
      assert.ok(isDanceId(id));
      assert.ok(isDanceClip(danceClip(id)));
      assert.ok(rawMessage('en', `avatarCreator.stylized.dance.${id}`), `en ${id}`);
      assert.ok(rawMessage('tr', `avatarCreator.stylized.dance.${id}`), `tr ${id}`);
    }
    for (const key of ['tab.animation', 'cat.dance', 'danceTitle', 'danceNone', 'danceHint']) {
      assert.ok(rawMessage('en', `avatarCreator.stylized.${key}`), `en ${key}`);
      assert.ok(rawMessage('tr', `avatarCreator.stylized.${key}`), `tr ${key}`);
    }
    assert.equal(isDanceId('moonwalk'), false);
    assert.equal(isDanceClip('Idle'), false);
    assert.equal(isDanceClip('dance.nope'), false);
  });

  for (const sex of SEXES) {
    it(`${sex}: dances.glb holds every dance with a rotation for all 69 bones and the hips translation`, () => {
      const file = join(ROOT, 'assets', 'avatar-creator', sex, 'dances.glb');
      assert.ok(statSync(file).size < 3_000_000, 'the dance file stays small');
      const g = readGlb(file);
      assert.deepEqual(g.json.animations.map((a) => a.name).sort(), DANCES.map(danceClip).sort());
      for (const a of g.json.animations) {
        assert.equal(a.channels.filter((c) => c.target.path === 'rotation').length, 69, `${a.name}: 69 rotations`);
        assert.equal(a.channels.filter((c) => c.target.path === 'translation').length, 1, `${a.name}: hips translation`);
        const hips = a.channels.find((c) => c.target.path === 'translation')!;
        assert.equal(g.json.nodes[hips.target.node]!.name, 'Hips');
        let end = 0;
        for (const ch of a.channels) {
          const t = values(g, a.samplers[ch.sampler]!.input);
          end = Math.max(end, t[t.length - 1]!);
          const v = values(g, a.samplers[ch.sampler]!.output);
          if (ch.target.path === 'rotation') for (let k = 0; k < v.length; k += 4) assert.ok(Math.abs(Math.hypot(v[k]!, v[k + 1]!, v[k + 2]!, v[k + 3]!) - 1) < 1e-3, `${a.name}: unit quaternion`);
          else for (const x of v) assert.ok(Number.isFinite(x));
        }
        assert.ok(end >= 1.5 && end <= 14, `${a.name}: ${end.toFixed(1)} s is a dance loop length`);
      }
    });
    it(`${sex}: the creator's own clip list and manifest are untouched by the dances`, () => {
      const m = JSON.parse(readFileSync(join(ROOT, 'assets', 'avatar-creator', sex, 'manifest.json'), 'utf8')) as { clips: string[] };
      assert.equal(m.clips.filter((c) => isDanceClip(c)).length, 0);
      const anims = readGlb(join(ROOT, 'assets', 'avatar-creator', sex, 'anims.glb'));
      assert.equal(anims.json.animations.filter((a) => isDanceClip(a.name)).length, 0);
    });
  }

  it('the asset table points at the dance files of both bodies', () => {
    const src = readFileSync(join(ROOT, 'src', 'features', 'avatar', 'creator3d', 'runtime', 'stylizedAssets.ts'), 'utf8');
    for (const sex of SEXES) assert.ok(src.includes(`avatar-creator/${sex}/dances.glb`));
  });
});

describe('the chosen dance is part of the look and is stored with it', () => {
  it('a new look has no dance; setDance sets and clears it; unknown ids are refused', () => {
    const look = defaultStylizedLook('female');
    assert.equal(look.dance, undefined);
    const dancing = setDance(look, 'salsa');
    assert.equal(dancing.dance, 'salsa');
    assert.equal(setDance(dancing, 'salsa'), dancing);
    assert.equal('dance' in setDance(dancing, null), false);
    assert.equal(setDance(look, null), look);
    assert.equal(setDance(look, 'moonwalk' as never), look);
  });
  it('reading a stored look keeps a valid dance and drops anything else', () => {
    for (const sex of SEXES) {
      assert.equal(normalizeStylizedLook({ dance: 'kpop' }, sex).dance, 'kpop');
      for (const bad of ['moonwalk', 7, null, ['kpop'], { id: 'kpop' }]) assert.equal('dance' in normalizeStylizedLook({ dance: bad }, sex), false);
      assert.equal('dance' in normalizeStylizedLook({}, sex), false);
    }
  });
  it('a dance survives save and load of the whole config, and stays small', () => {
    for (const sex of SEXES) {
      const config = createStylizedConfig(sex);
      const next = withStylizedLook(config, setDance(config.stylized!, 'shimSham'));
      const stored = JSON.parse(JSON.stringify(serializeCreatorConfig(next)));
      assert.equal(stored.stylized.dance, 'shimSham');
      assert.equal(normalizeCreatorConfig(stored).stylized?.dance, 'shimSham');
      assert.ok(creatorConfigBytes(next) - creatorConfigBytes(config) <= 24);
      assert.equal(switchStylizedSex(next, sex === 'male' ? 'female' : 'male').stylized?.dance, 'shimSham');
    }
  });
  it('a config saved without a dance still loads (older saves)', () => {
    const stored = JSON.parse(JSON.stringify(serializeCreatorConfig(createStylizedConfig('male'))));
    assert.equal(normalizeCreatorConfig(stored).stylized?.dance, undefined);
  });
  it('the avatar plays its dance, else its idle clip', () => {
    const config = createStylizedConfig('female');
    assert.equal(avatarClip(config), config.idleClip);
    assert.equal(avatarClip(withStylizedLook(config, setDance(config.stylized!, 'rumba'))), 'dance.rumba');
  });
});
