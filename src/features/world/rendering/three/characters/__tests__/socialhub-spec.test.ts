import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';

import { SOCIALHUB_ALWAYS, SOCIALHUB_CLIPS, SOCIALHUB_EYE_MATERIAL, SOCIALHUB_IDS, SOCIALHUB_PRESETS, isSocialHubPartVisible, socialHubOutfits } from '../socialHubSpec.ts';

interface GltfJson {
  nodes: Array<{ name: string; mesh?: number }>;
  materials: Array<{ name: string; pbrMetallicRoughness?: { baseColorTexture?: unknown } }>;
  animations: Array<{ name: string }>;
  images?: unknown[];
  textures?: unknown[];
}

function readGlbJson(file: URL): GltfJson {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('utf8', 0, 4), 'glTF');
  const len = b.readUInt32LE(12);
  return JSON.parse(b.toString('utf8', 20, 20 + len)) as GltfJson;
}

const FILE: Record<(typeof SOCIALHUB_IDS)[number], string> = { sh_male: 'male', sh_female: 'female' };
const dir = new URL('../../../../../../../assets/characters/socialhub/', import.meta.url);

describe('SocialHub original characters', () => {
  for (const id of SOCIALHUB_IDS) {
    const gltf = readGlbJson(new URL(`${FILE[id]}.glb`, dir));
    const meshes = new Set(gltf.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name));

    it(`${id}: every mesh node named by an outfit preset exists in the GLB (Three.js names meshes after glTF nodes)`, () => {
      for (const name of SOCIALHUB_ALWAYS[id]) assert.ok(meshes.has(name), name);
      for (const [outfit, parts] of Object.entries(SOCIALHUB_PRESETS[id])) for (const p of parts ?? []) assert.ok(meshes.has(p), `${outfit}: ${p}`);
    });

    it(`${id}: every garment mesh belongs to at least one outfit, so nothing is unreachable`, () => {
      const used = new Set<string>([...SOCIALHUB_ALWAYS[id], ...Object.values(SOCIALHUB_PRESETS[id]).flat()]);
      for (const m of meshes) assert.ok(used.has(m), `unused mesh ${m}`);
    });

    it(`${id}: all clips exist and no texture is embedded (React Native cannot decode embedded images)`, () => {
      const clips = new Set(gltf.animations.map((a) => a.name));
      for (const c of SOCIALHUB_CLIPS) assert.ok(clips.has(c), c);
      assert.equal(gltf.images, undefined);
      assert.equal(gltf.textures, undefined);
      for (const m of gltf.materials) assert.equal(m.pbrMetallicRoughness?.baseColorTexture, undefined, m.name);
      assert.ok(gltf.materials.some((m) => m.name === SOCIALHUB_EYE_MATERIAL[id]));
      assert.ok(fs.existsSync(new URL(`${FILE[id]}_eye.png`, dir)));
    });

    it(`${id}: shows only the chosen outfit's garments`, () => {
      const outfits = socialHubOutfits(id);
      assert.ok(outfits.length >= 4);
      const [a, b] = [outfits[0]!, outfits[1]!];
      for (const m of SOCIALHUB_ALWAYS[id]) assert.equal(isSocialHubPartVisible(id, m, a), true);
      const onlyB = SOCIALHUB_PRESETS[id][b]!.find((p) => !SOCIALHUB_PRESETS[id][a]!.includes(p));
      if (onlyB) assert.equal(isSocialHubPartVisible(id, onlyB, a), false);
    });
  }
});
