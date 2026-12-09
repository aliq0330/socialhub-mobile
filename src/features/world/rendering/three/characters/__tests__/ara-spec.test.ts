import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';

import { ARA_CLIPS, ARA_DEFAULT_LOOK, ARA_HAIR_COLORS, ARA_IDS, ARA_MATERIAL_ROLE, ARA_OUTFIT_COLORS, ARA_SHOE_COLORS, ARA_SKIN_TONES, araGainFor, araTintFor, type AraManifest } from '../araSpec.ts';

interface GltfJson {
  materials: Array<{ name: string; pbrMetallicRoughness?: { baseColorTexture?: unknown }; normalTexture?: unknown }>;
  animations: Array<{ name: string }>;
  skins: Array<{ joints: number[] }>;
  images?: unknown[];
  textures?: unknown[];
  bufferViews: Array<{ byteOffset?: number; byteLength: number }>;
  buffers: Array<{ byteLength: number }>;
}

const FILE = { ara_male: 'male', ara_female: 'female' } as const;
const dir = new URL('../../../../../../../assets/characters/ara/', import.meta.url);

function readGlb(file: URL): { json: GltfJson; binLength: number } {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('utf8', 0, 4), 'glTF');
  const jlen = b.readUInt32LE(12);
  const binLength = b.readUInt32LE(20 + jlen);
  return { json: JSON.parse(b.toString('utf8', 20, 20 + jlen)) as GltfJson, binLength };
}

describe('Ara realistic characters', () => {
  for (const id of ARA_IDS) {
    const { json, binLength } = readGlb(new URL(`${FILE[id]}.glb`, dir));
    const manifest = JSON.parse(fs.readFileSync(new URL(`${FILE[id]}/manifest.json`, dir), 'utf8')) as AraManifest;

    it(`${id}: all clips exist, there is a skeleton, and no texture is embedded`, () => {
      const clips = new Set(json.animations.map((a) => a.name));
      for (const c of ARA_CLIPS) assert.ok(clips.has(c), c);
      assert.ok(json.skins[0]!.joints.length >= 60);
      assert.equal(json.images, undefined);
      assert.equal(json.textures, undefined);
      for (const m of json.materials) {
        assert.equal(m.pbrMetallicRoughness?.baseColorTexture, undefined, m.name);
        assert.equal(m.normalTexture, undefined, m.name);
      }
    });

    it(`${id}: the binary chunk matches its buffer views (compaction did not break offsets)`, () => {
      assert.equal(json.buffers[0]!.byteLength, binLength);
      for (const v of json.bufferViews) assert.ok((v.byteOffset ?? 0) + v.byteLength <= binLength);
    });

    it(`${id}: every material has a manifest entry and every texture file exists`, () => {
      for (const m of json.materials) assert.ok(manifest.materials[m.name], m.name);
      for (const [name, e] of Object.entries(manifest.materials)) if (e.file) assert.ok(fs.existsSync(new URL(`${FILE[id]}/${e.file}`, dir)), name);
      for (const name of Object.keys(ARA_MATERIAL_ROLE)) assert.ok(manifest.materials[name], name);
    });
  }

  it('gives each colourable material its swatch and leaves the other materials alone', () => {
    assert.equal(araTintFor('Skin', { ...ARA_DEFAULT_LOOK, skin: 'brown' }), ARA_SKIN_TONES.find((s) => s.id === 'brown')!.color);
    assert.equal(araTintFor('Skin details', ARA_DEFAULT_LOOK), ARA_SKIN_TONES[0]!.color);
    assert.equal(araTintFor('Hair', { ...ARA_DEFAULT_LOOK, hair: 'blonde' }), ARA_HAIR_COLORS.find((s) => s.id === 'blonde')!.color);
    assert.equal(araTintFor('Outfit', { ...ARA_DEFAULT_LOOK, outfit: 'red' }), ARA_OUTFIT_COLORS.find((s) => s.id === 'red')!.color);
    assert.equal(araTintFor('Shoes', { ...ARA_DEFAULT_LOOK, shoes: 'black' }), ARA_SHOE_COLORS.find((s) => s.id === 'black')!.color);
    for (const m of ['Eyes', 'Eyebrows', 'Eyelashes', 'Teeth', 'Tongue']) assert.equal(araTintFor(m, ARA_DEFAULT_LOOK), null, m);
    assert.equal(araTintFor('Skin', { ...ARA_DEFAULT_LOOK, skin: 'nonsense' }), ARA_SKIN_TONES[0]!.color);
  });

  it('the default look keeps the painted textures (white tint, no brightening) except hair', () => {
    assert.equal(araGainFor('Skin', '#FFFFFF'), 1);
    assert.equal(araGainFor('Outfit', '#ffffff'), 1);
    assert.ok(araGainFor('Outfit', '#E0524A') > 1);
    assert.equal(araGainFor('Eyes', '#E0524A'), 1);
  });

  it('swatch ids are unique within a palette', () => {
    for (const p of [ARA_SKIN_TONES, ARA_HAIR_COLORS, ARA_OUTFIT_COLORS, ARA_SHOE_COLORS]) assert.equal(new Set(p.map((s) => s.id)).size, p.length);
  });
});
