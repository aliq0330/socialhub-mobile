import assert from 'node:assert/strict';
import { ONLINE_FILES } from '../../../../core/online/files.ts';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { FORMER_CLIPS, IDLE_CLIP, avatarClip, clipPace, isAvatarClip, readClip } from '../engine/animations.ts';
import { wornHairColor, CLOTHES, clothesFor, coveredBy, isClothFor, putOn, slotOf, withoutClothes, wornClothes, type ClothDef } from '../engine/clothes.ts';
import { AVATAR_HEIGHT_CM, CREATOR_CONFIG_MAX_BYTES, createDefaultCreatorConfig, creatorConfigBytes, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import { COSTUMES, COSTUME_BEARDS, withoutCostumeBeard, costumesFor, isWearing, wearCostume } from '../engine/costumes.ts';
import { AVATAR_CLIPS, CLOTH_IDS, CLOTH_SLOTS, CREATOR_SCHEMA_VERSION, FACE_IDS, SEXES, WING_IDS, type ClothSlot } from '../engine/types.ts';
import { DEFAULT_GARMENT_LOOK, decodeBase64, encodeBase64, indexBelow, maskBodyIndex, maskBodyIndexAll, readBodyMask, readGarmentLook } from '../runtime/bodyMask.ts';
import { holdTextures } from '../runtime/textureUse.ts';
import { demoCreatorConfig } from '../demo.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const AVATARS = join(ROOT, 'assets', 'avatars');

/** The JSON part and the binary part of a GLB file. */
function glb(file: string): { doc: Record<string, unknown> & { nodes: Array<{ name: string }>; animations?: Array<{ name: string; channels: Array<{ target: { path: string; node?: number } }> }>; skins?: Array<{ joints: number[] }>; meshes?: unknown[]; images?: unknown[]; textures?: unknown[] }; bytes: number } {
  const data = readFileSync(file);
  assert.equal(data.toString('utf8', 0, 4), 'glTF');
  const jsonLength = data.readUInt32LE(12);
  return { doc: JSON.parse(data.toString('utf8', 20, 20 + jsonLength)), bytes: data.length };
}

describe('the avatar config: the man or the woman and an animation', () => {
  it('a new config is schema 7 with the sex and nothing else', () => {
    const c = createDefaultCreatorConfig('female', '2026-12-16T00:00:00Z');
    assert.deepEqual(c, { schemaVersion: CREATOR_SCHEMA_VERSION, sex: 'female', updatedAt: '2026-12-16T00:00:00Z' });
    assert.equal(CREATOR_SCHEMA_VERSION, 7);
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
    assert.deepEqual(c, { schemaVersion: 7, sex: 'female', updatedAt: '2026-12-01T00:00:00Z' });
    assert.deepEqual(Object.keys(serializeCreatorConfig(c)).sort(), ['schemaVersion', 'sex', 'updatedAt']);
  });
  it('damaged input becomes a valid config; an unknown animation is dropped, a known one kept', () => {
    for (const bad of [null, undefined, 42, 'x', [], { sex: 'robot' }, { sex: 7 }]) {
      const c = normalizeCreatorConfig(bad);
      assert.ok(SEXES.includes(c.sex));
      assert.equal(c.schemaVersion, 7);
      assert.equal(typeof c.updatedAt, 'string');
    }
    assert.equal(normalizeCreatorConfig({ sex: 'male', animation: 'macarena' }).animation, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'male', animation: 'Yawn' }).animation, 'Yawn');
    assert.equal(normalizeCreatorConfig({ sex: 'male', animation: 'Walk' }).animation, 'Walk');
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
    assert.ok(!creatorConfigsEqual(a, { ...a, animation: 'Yawn' }));
    assert.ok(creatorConfigsEqual(a, { ...a, animation: IDLE_CLIP }));
  });
  it('the avatar plays its chosen animation, else the idle clip', () => {
    assert.equal(avatarClip({}), IDLE_CLIP);
    assert.equal(avatarClip({ animation: 'Macarena' }), 'Macarena');
    assert.ok(isAvatarClip(IDLE_CLIP));
    assert.ok(!isAvatarClip('Idle_11'));
  });
  it('heights are fixed per sex and the demo players are the man or the woman, the same every time', () => {
    assert.ok(AVATAR_HEIGHT_CM.male > AVATAR_HEIGHT_CM.female);
    assert.equal(demoCreatorConfig('bot-1'), demoCreatorConfig('bot-1'));
    const sexes = new Set(Array.from({ length: 30 }, (_, i) => demoCreatorConfig(`bot-${i}`).sex));
    assert.deepEqual([...sexes].sort(), ['female', 'male']);
  });
});

describe('the clothes: a garment belongs to one body', () => {
  it('each body keeps its own top and never gets the other one; an unknown garment is dropped', () => {
    assert.equal(normalizeCreatorConfig({ sex: 'female', top: 'female_top_beige_knit' }).top, 'female_top_beige_knit');
    assert.equal(normalizeCreatorConfig({ sex: 'male', top: 'female_top_beige_knit' }).top, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'male', top: 'male_sweater_taupe_knit' }).top, 'male_sweater_taupe_knit');
    assert.equal(normalizeCreatorConfig({ sex: 'female', top: 'male_sweater_taupe_knit' }).top, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'female', top: 'hoodie' }).top, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'female', top: 7 }).top, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'female' }).top, undefined);
  });
  it('the stored document carries the top only when one is worn, and stays tiny', () => {
    const naked = createDefaultCreatorConfig('female', 'a');
    const dressed = { ...naked, top: 'female_top_beige_knit' as const };
    assert.ok(!('top' in serializeCreatorConfig(naked)));
    assert.equal(serializeCreatorConfig(dressed).top, 'female_top_beige_knit');
    assert.ok(creatorConfigBytes(dressed) < 250);
    assert.deepEqual(normalizeCreatorConfig(serializeCreatorConfig(dressed)), { ...dressed, updatedAt: 'a' });
  });
  it('a change of clothes is a change of avatar', () => {
    const naked = createDefaultCreatorConfig('female', 'a');
    assert.ok(!creatorConfigsEqual(naked, { ...naked, top: 'female_top_beige_knit' }));
    assert.ok(creatorConfigsEqual({ ...naked, top: 'female_top_beige_knit' }, { ...naked, top: 'female_top_beige_knit', updatedAt: 'b' }));
  });
  it('the registry lists every id once, with the body it was fitted to', () => {
    assert.deepEqual(CLOTHES.map((c) => c.id).sort(), [...CLOTH_IDS].sort());
    assert.equal(SEXES.flatMap((sex) => CLOTH_SLOTS.flatMap((slot) => clothesFor(sex, slot))).length, CLOTH_IDS.length);
    // the garment studio's importer adds garments, so the lists grow: the first two stay, and every id names its own body
    assert.ok(clothesFor('female').some((c) => c.id === 'female_top_beige_knit'));
    assert.ok(clothesFor('male').some((c) => c.id === 'male_sweater_taupe_knit'));
    for (const c of CLOTHES) assert.ok(c.id.startsWith(`${c.sex}_`), `${c.id} is not named after its body`);
    assert.equal(new Set(CLOTHES.map((c) => c.id)).size, CLOTHES.length);
    assert.ok(isClothFor('female_top_beige_knit', 'female') && !isClothFor('female_top_beige_knit', 'male'));
    assert.ok(isClothFor('male_sweater_taupe_knit', 'male') && !isClothFor('male_sweater_taupe_knit', 'female'));
  });
  it('a garment is kept only on its own slot, and the slots are top, bottom, shoes and hair', () => {
    assert.deepEqual([...CLOTH_SLOTS], ['top', 'bottom', 'shoes', 'hair']);
    for (const c of CLOTHES) {
      assert.ok((CLOTH_SLOTS as readonly string[]).includes(c.slot), c.id);
      assert.equal(slotOf(c.id), c.slot);
      for (const slot of CLOTH_SLOTS) {
        const read = normalizeCreatorConfig({ sex: c.sex, [slot]: c.id });
        assert.equal(read[slot], slot === c.slot ? c.id : undefined, `${c.id} on ${slot}`);
      }
    }
    assert.equal(normalizeCreatorConfig({ sex: 'male', bottom: 'jeans', shoes: 3, hair: null }).bottom, undefined);
  });
  it('worn garments come in slot order; a change of body drops them all; a change on any slot is a change of avatar', () => {
    assert.deepEqual(wornClothes({ hair: 'b' as never, top: 'a' as never }), ['a', 'b']);
    assert.deepEqual(wornClothes({}), []);
    const dressed = { ...createDefaultCreatorConfig('male', 'a'), top: 'male_sweater_taupe_knit' as const };
    assert.deepEqual(withoutClothes(dressed), createDefaultCreatorConfig('male', 'a'));
    for (const slot of CLOTH_SLOTS) {
      const other = { ...dressed, [slot]: undefined };
      assert.equal(creatorConfigsEqual(dressed, other), slot !== 'top', slot);
    }
  });
});

describe('one-piece garments and costumes', () => {
  const man = createDefaultCreatorConfig('male', 'a');
  it('a robe takes the trousers off, trousers take the robe off, and what it does not cover stays', () => {
    const dressed = { ...man, top: 'male_top_white_tee' as const, bottom: 'male_bottom_blue_jeans' as const, shoes: 'male_shoes_brown_boots' as const };
    const robed = putOn(dressed, 'top', 'male_top_king');
    assert.deepEqual([robed.top, robed.bottom, robed.shoes], ['male_top_king', undefined, 'male_shoes_brown_boots']);
    assert.ok(!('bottom' in robed));
    const again = putOn(robed, 'bottom', 'male_bottom_blue_jeans');
    assert.deepEqual([again.top, again.bottom, again.shoes], [undefined, 'male_bottom_blue_jeans', 'male_shoes_brown_boots']);
    assert.equal(putOn(robed, 'top', null).top, undefined);
    assert.equal(putOn(robed, 'top', 'male_top_white_tee').top, 'male_top_white_tee');
  });
  it('a stored look that names both keeps the one-piece garment only, wherever it is read', () => {
    const both = { sex: 'male', top: 'male_top_knight', bottom: 'male_bottom_blue_jeans', shoes: 'male_shoes_brown_boots', hair: 'male_hair_knight_helmet' };
    const read = normalizeCreatorConfig(both);
    assert.deepEqual([read.top, read.bottom, read.shoes, read.hair], ['male_top_knight', undefined, undefined, 'male_hair_knight_helmet']);
    assert.deepEqual(wornClothes(both as never), ['male_top_knight', 'male_hair_knight_helmet']);
  });
  it('only a top covers other slots, and never its own', () => {
    for (const c of CLOTHES) if (c.covers) assert.ok(c.slot === 'top' && c.covers.length > 0 && !c.covers.includes('top'), c.id);
  });
  it('each body has at least eight costumes of its own garments; putting one on is exactly that look, and it survives saving', () => {
    assert.equal(new Set(COSTUMES.map((c) => c.id)).size, COSTUMES.length);
    for (const sex of SEXES) assert.ok(costumesFor(sex).length >= 8, sex);
    for (const c of COSTUMES) {
      const before = { ...createDefaultCreatorConfig(c.sex, 'a'), wings: 'celestial' as const, ...(c.sex === 'male' ? { bottom: 'male_bottom_blue_jeans' as const, hair: 'male_hair_quiff' as const } : { bottom: 'female_bottom_denim_skirt' as const, hair: 'female_hair_ponytail' as const }) };
      for (const slot of CLOTH_SLOTS) if (c.wear[slot]) assert.ok(isClothFor(c.wear[slot], c.sex, slot), `${c.id}: ${slot}`);
      for (const slot of coveredBy(c.wear.top)) assert.equal(c.wear[slot], undefined, `${c.id} wears something under its one-piece garment`);
      const on = wearCostume(before, c);
      assert.ok(isWearing(on, c) && !isWearing(before, c), c.id);
      assert.equal(on.wings, 'celestial');
      assert.ok(isWearing(normalizeCreatorConfig(serializeCreatorConfig(on)), c), `${c.id} after saving`);
      assert.ok(creatorConfigBytes(on) < 400);
      for (const lang of ['en', 'tr'] as const) assert.ok(rawMessage(lang, `avatarCreator.costume.${c.id}`), `${lang} missing: ${c.id}`);
    }
  });
});

describe('headgear over hair (tools/avatars/hair/headgear.py)', () => {
  const files = readFileSync(join(ROOT, 'src', 'features', 'avatar', 'creator3d', 'runtime', 'avatarAssets.ts'), 'utf8');
  const triangles = (file: string) => {
    const doc = glb(join(AVATARS, file)).doc as unknown as { accessors: Array<{ count: number }>; meshes: Array<{ primitives: Array<{ indices: number; attributes: Record<string, number> }> }> };
    const p = doc.meshes[0]!.primitives[0]!;
    return { n: doc.accessors[p.indices]!.count / 3, strands: p.attributes._HAIR !== undefined };
  };
  it('a crown, circlet or hat has a mesh of strands under it, takes a hair colour, and both together stay as light as one garment', () => {
    const over = CLOTHES.filter((c) => c.underHair);
    assert.equal(over.length, 9);
    for (const c of CLOTHES) {
      const under = new RegExp(`\\n  ${c.id}: \\{[^}]*under: '([^']+)'`).exec(files)?.[1];
      assert.equal(under !== undefined, c.underHair !== undefined, c.id);
      if (!under) continue;
      assert.equal(wornHairColor({ hair: c.id }), c.underHair);
      assert.equal(wornHairColor({ hair: c.id, hairColor: 'rose' }), 'rose');
      const [hat, hair] = [triangles(`clothes/${c.id}.glb`), triangles(under)];
      assert.ok(hair.strands && !hat.strands && hat.n + hair.n <= 15000, `${c.id}: ${hat.n} + ${hair.n}`);
    }
  });
  it('a costume with a beard gives it to whoever has none and takes it along again; a beard of one\'s own stays', () => {
    const king = COSTUMES.find((c) => c.id === 'male_king')!;
    const knight = COSTUMES.find((c) => c.id === 'male_knight')!;
    const shaved = createDefaultCreatorConfig('male', 'a');
    const on = wearCostume(shaved, king);
    assert.deepEqual([on.beard, on.mustache], ['full', 'natural']);
    assert.equal(wearCostume(on, knight).beard, undefined);
    assert.equal(withoutCostumeBeard(on).mustache, undefined);
    const own = wearCostume({ ...shaved, beard: 'goatee' }, king);
    assert.deepEqual([own.beard, own.mustache], ['goatee', undefined]);
    assert.equal(wearCostume(own, knight).beard, 'goatee');
    for (const id of Object.keys(COSTUME_BEARDS)) assert.ok(COSTUMES.some((c) => c.id === id && c.sex === 'male'), id);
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
    for (const id of CLOTH_IDS) {
      assert.ok(rawMessage('en', `avatarCreator.cloth.${id}`), `en missing: ${id}`);
      assert.ok(rawMessage('tr', `avatarCreator.cloth.${id}`), `tr missing: ${id}`);
    }
  });
});

describe('the avatar files (assets/avatars)', () => {
  const files = ['male.glb', 'female.glb', 'clips.glb', 'male_base.jpg', 'male_normal.jpg', 'male_mr.jpg', 'female_base.jpg', 'female_normal.jpg', 'female_mr.jpg', 'female_under_base.jpg', 'female_under_normal.jpg', 'female_under_mr.jpg', 'info.json'];
  it('are all there; what travels with the app stays small, the garments wait on the file server (docs/ONLINE-FILES.md)', () => {
    for (const f of files) assert.ok(existsSync(join(AVATARS, f)), f);
    const sizeOf = (p: string): number => (statSync(p).isDirectory() ? readdirSync(p).reduce((sum, f) => sum + sizeOf(join(p, f)), 0) : statSync(p).size);
    const MB = 1024 * 1024;
    const online = [...new Map(Object.values(ONLINE_FILES).map(([hash, bytes]) => [hash, bytes])).values()].reduce((a, b) => a + b, 0);
    const carried = sizeOf(AVATARS) - Object.keys(ONLINE_FILES).reduce((sum, f) => sum + statSync(join(AVATARS, f)).size, 0);
    // before 2026-12-28 everything travelled with the app, and the whole folder had to stay under 56 MB
    assert.ok(carried < 25 * MB, `${carried} bytes in the app`);
    assert.ok(online < 120 * MB, `${online} bytes on the server`);
    // one garment of a stranger costs little to fetch
    for (const [f, [, bytes]] of Object.entries(ONLINE_FILES)) assert.ok(bytes < 700 * 1024, `${f}: ${bytes} bytes`);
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
  it('clips.glb has every clip of AVATAR_CLIPS, the woman\'s own standing, walking and running, and only rotations plus the hips\' translation', () => {
    const { doc } = glb(join(AVATARS, 'clips.glb'));
    const names = new Set(doc.animations!.map((a) => a.name));
    for (const clip of AVATAR_CLIPS) assert.ok(names.has(clip), clip);
    for (const own of ['Idle.f', 'Walk.f', 'Run.f']) assert.ok(names.has(own), own);
    // "<clip>.a": her own turn of the upper arms over a shared clip, and nothing else (tools/avatars/body/arms.py)
    const arms = doc.animations!.filter((a) => a.name.endsWith('.a'));
    assert.ok(arms.length > 0);
    for (const a of arms) {
      assert.ok(names.has(a.name.slice(0, -2)), a.name);
      const turned = a.channels.map((ch) => doc.nodes[ch.target.node!]!.name);
      assert.ok(turned.length > 0 && turned.every((n) => n === 'mixamorig:LeftArm' || n === 'mixamorig:RightArm'), `${a.name}: ${turned}`);
    }
    assert.equal(names.size, AVATAR_CLIPS.length + 3 + arms.length);
    for (const a of doc.animations!) for (const ch of a.channels) assert.ok(ch.target.path === 'rotation' || ch.target.path === 'translation', `${a.name}: ${ch.target.path}`);
    assert.ok(!doc.meshes?.length && !doc.skins?.length);
  });
  it('a movement chosen before 2026-12-22 becomes a fitting one of today, and an unknown one is dropped', () => {
    for (const [old, clip] of Object.entries(FORMER_CLIPS)) {
      assert.ok(isAvatarClip(clip), old);
      assert.equal(normalizeCreatorConfig({ schemaVersion: 7, sex: 'male', animation: old }).animation, clip);
    }
    assert.equal(readClip('constructor'), null);
    assert.equal(normalizeCreatorConfig({ schemaVersion: 7, sex: 'male', animation: 'Backflip' }).animation, undefined);
  });
  it('walking feet keep pace with the floor: the speeds are those of the built clips', () => {
    const info = JSON.parse(readFileSync(join(AVATARS, 'info.json'), 'utf8')) as { clips: Record<string, { metresPerSecond?: number }> };
    for (const [sex, end] of [['male', ''], ['female', '.f']] as const) {
      for (const clip of ['Walk', 'Run']) {
        const own = info.clips[clip + end]!.metresPerSecond!;
        assert.ok(Math.abs(clipPace(clip, sex, own, 1.9) - 1) < 1e-9, `${sex} ${clip}`);
        assert.ok(Math.abs(clipPace(clip, sex, own * 1.2, 1.9) - 1.2) < 1e-9);
        assert.ok(clipPace(clip, sex, 0, 1.9) > 0.5 && clipPace(clip, sex, 99, 1.9) < 1.8);
      }
      assert.equal(clipPace('Macarena', sex, 3, 1.9), 1);
    }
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

/**
 * Where each slot's garment may lie on the 1.9 m model (file units). A top: from the hips (a coat: the upper thigh, y 0.75) to the neck (a shirt's collar stands up to y 1.72), sleeves ending at the wrist,
 * not over the hand (the woman's wrist is at x = 0.70, the man's at 0.72 with the hand from 0.74). A bottom: from the waist (a high-waisted skirt: y 1.32) down to
 * the ankle, not below the sole. Shoes: round the feet, high boots and laced sandals up to the knee. Hair (and helmets, hats and crowns): on the head, horns and
 * pointed hats up to y 2.2; long hair falls to the hips at most. A one-piece garment (`covers`) may also go where the slots it covers go.
 */
const SLOT_RANGE: Record<ClothSlot, (sex: 'male' | 'female') => { minY: number; maxY: number; maxX: number }> = {
  top: (sex) => ({ minY: 0.75, maxY: 1.72, maxX: sex === 'male' ? 0.725 : 0.7 }),
  bottom: () => ({ minY: 0.02, maxY: 1.33, maxX: 0.36 }),
  shoes: () => ({ minY: -0.02, maxY: 0.75, maxX: 0.3 }),
  hair: () => ({ minY: 0.9, maxY: 2.2, maxX: 0.32 }),
};
/** The share of the body's triangles a garment of each slot may hide. */
/** A one-piece garment reaches from the soles (or its hem) to the neck; one that also covers the hair has a hood, and that suit has gloves over the palm. */
const rangeOf = (c: ClothDef) => {
  const own = SLOT_RANGE[c.slot](c.sex);
  if (!c.covers) return own;
  const hooded = c.covers.includes('hair');
  return { minY: -0.04, maxY: hooded ? 1.95 : own.maxY, maxX: hooded ? 0.83 : own.maxX };
};
const HIDDEN_SHARE: Record<ClothSlot, [number, number]> = { top: [0.1, 0.5], bottom: [0.05, 0.5], shoes: [0.005, 0.2], hair: [0, 0.15] };

describe('the garments (assets/avatars/clothes)', () => {
  /** Reads a vertex attribute of the first primitive (tightly packed, as the tool writes it). */
  function attribute(file: string, name: string): { values: Float64Array; count: number; components: number } {
    const data = readFileSync(file);
    const jsonLength = data.readUInt32LE(12);
    const doc = JSON.parse(data.toString('utf8', 20, 20 + jsonLength)) as { accessors: Array<{ bufferView: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string }>; bufferViews: Array<{ byteOffset?: number }>; meshes: Array<{ primitives: Array<{ attributes: Record<string, number> }> }> };
    const bin = 20 + jsonLength + 8;
    const a = doc.accessors[doc.meshes[0]!.primitives[0]!.attributes[name]!]!;
    const components = { VEC3: 3, VEC4: 4 }[a.type as 'VEC3' | 'VEC4'];
    const start = bin + (doc.bufferViews[a.bufferView]!.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const values = new Float64Array(a.count * components);
    for (let i = 0; i < values.length; i += 1) {
      values[i] = a.componentType === 5126 ? data.readFloatLE(start + i * 4) : a.componentType === 5123 ? data.readUInt16LE(start + i * 2) : data.readUInt8(start + i);
      if (a.normalized) values[i] = values[i]! / (a.componentType === 5123 ? 65535 : 255);
    }
    return { values, count: a.count, components };
  }

  /** The files of each garment as the app loads them (runtime/avatarAssets.ts). */
  const FILES = new Map([...readFileSync(join(ROOT, 'src', 'features', 'avatar', 'creator3d', 'runtime', 'avatarAssets.ts'), 'utf8').matchAll(/^ {2}((?:fe)?male_\w+): (\{\s*mesh: 'clothes[^}]*\}),$/gm)].map((m) => [
    m[1]!,
    Object.fromEntries([...m[2]!.matchAll(/(\w+): 'clothes\/([^']+)'/g)].map((f) => [f[1]!, f[2]!])) as { mesh: string; base: string; normal: string; alpha?: string },
  ]));
  const fileOf = (id: string, kind: 'mesh' | 'base' | 'normal') => join(AVATARS, 'clothes', FILES.get(id)![kind]);
  it('a dyed garment is another colour of a garment of the same body and slot, and loads its mesh and folds', () => {
    const dyed = CLOTHES.filter((c) => c.dyeOf);
    assert.ok(dyed.length >= 50, `${dyed.length}`);
    for (const c of dyed) {
      const of = CLOTHES.find((o) => o.id === c.dyeOf)!;
      assert.ok(of && !of.dyeOf && of.sex === c.sex && of.slot === c.slot, c.id);
      const [mine, its] = [FILES.get(c.id)!, FILES.get(of.id)!];
      assert.deepEqual({ ...mine, base: '' }, { ...its, base: '' }, c.id);
      assert.equal(mine.base, `${c.id}_base.jpg`);
    }
  });

  it('every garment of the registry has its files, and no file lies there that no garment uses', () => {
    assert.deepEqual([...FILES.keys()].sort(), CLOTHES.map((c) => c.id).sort());
    assert.deepEqual(readdirSync(join(AVATARS, 'clothes')).sort(), [...new Set([...FILES.values()].flatMap((f) => Object.values(f)))].sort());
  });
  it('a hair in a natural or fashion colour is one of the hairs that take a colour: they all share the same two pictures of strands', () => {
    for (const c of CLOTHES) assert.equal(FILES.get(c.id)!.base === 'hair_strands_base.jpg', c.hairColor !== undefined, c.id);
  });
  it('a garment cut out by a picture (hair cards) has a small square PNG for it, and only such a garment has one', () => {
    for (const id of CLOTH_IDS) {
      const doc = glb(fileOf(id, 'mesh')).doc as unknown as { meshes: Array<{ extras?: unknown }> };
      const alpha = FILES.get(id)!.alpha;
      assert.equal(alpha !== undefined, readGarmentLook(doc.meshes[0]!.extras)?.alphaTest !== undefined, id);
      if (!alpha) continue;
      const file = join(AVATARS, 'clothes', alpha);
      const data = readFileSync(file);
      assert.equal(data.toString('latin1', 1, 4), 'PNG', id);
      const [w, h] = [data.readUInt32BE(16), data.readUInt32BE(20)];
      assert.ok(w === h && (w & (w - 1)) === 0 && w <= 1024 && data.length < 300 * 1024, `${id}: ${w}x${h}, ${data.length} bytes`);
    }
  });
  it('each body has at least ten hairs, tops, bottoms and shoes, and every garment is in THIRD_PARTY.md', () => {
    const licence = readFileSync(join(AVATARS, 'THIRD_PARTY.md'), 'utf8');
    for (const sex of SEXES) for (const slot of CLOTH_SLOTS) assert.ok(clothesFor(sex, slot).length >= 10, `${sex} ${slot}`);
    for (const id of CLOTH_IDS) assert.ok(licence.includes(`\`clothes/${id}.glb\``) || licence.includes(`\`clothes/${id}.*\``), `${id} has no licence row`);
    for (const row of licence.split('\n')) if (row.startsWith('| `clothes/')) assert.ok(!row.includes('GPL'), row);
  });
  it('each garment is one light skinned mesh on exactly the skeleton of its body (so it can be bound to the body\'s skeleton)', () => {
    for (const c of CLOTHES) {
      const file = fileOf(c.id, 'mesh');
      const { doc, bytes } = glb(file);
      const body = glb(join(AVATARS, `${c.sex}.glb`)).doc;
      assert.equal(doc.meshes?.length, 1, c.id);
      assert.equal(doc.skins?.length, 1, c.id);
      assert.ok(!doc.images?.length && !doc.animations?.length, c.id);
      assert.deepEqual(doc.skins![0]!.joints.map((j) => doc.nodes[j]!.name), body.skins![0]!.joints.map((j) => body.nodes[j]!.name), `${c.id}: joints differ from the body's`);
      assert.deepEqual(doc.nodes.map((n) => n.name), body.nodes.map((n) => n.name), c.id);
      const index = (doc as unknown as { accessors: Array<{ count: number }>; meshes: Array<{ primitives: Array<{ indices: number }> }> });
      const triangles = index.accessors[index.meshes[0]!.primitives[0]!.indices]!.count / 3;
      assert.ok(triangles <= 15000, `${c.id}: ${triangles} triangles`);
      assert.ok(bytes < 600 * 1024, `${c.id}: ${bytes} bytes`);
    }
  });
  it('the knit: each garment has UVs, and its pictures are small square JPEGs whose sides are powers of two (they repeat)', () => {
    for (const c of CLOTHES) {
      const uv = glb(fileOf(c.id, 'mesh')).doc as unknown as { meshes: Array<{ primitives: Array<{ attributes: Record<string, number> }> }> };
      assert.ok(uv.meshes[0]!.primitives[0]!.attributes.TEXCOORD_0 !== undefined, `${c.id}: no UVs`);
      for (const kind of ['base', 'normal'] as const) {
        const data = readFileSync(fileOf(c.id, kind));
        assert.equal(data.readUInt16BE(0), 0xffd8, `${c.id}_${kind}: not a JPEG`);
        // the size is in the first SOF marker
        let i = 2;
        let size: [number, number] | null = null;
        while (i < data.length && !size) {
          const marker = data.readUInt16BE(i);
          const length = data.readUInt16BE(i + 2);
          if (marker >= 0xffc0 && marker <= 0xffc3) size = [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)];
          i += 2 + length;
        }
        assert.ok(size, `${c.id}_${kind}: no size`);
        const [w, h] = size!;
        assert.ok(w === h && (w & (w - 1)) === 0 && w <= 1024, `${c.id}_${kind}: ${w}x${h}`);
        assert.ok(data.length < 300 * 1024, `${c.id}_${kind}: ${data.length} bytes`);
      }
    }
  });
  it('the body under each garment is masked for exactly that body, and most of the body stays drawn', () => {
    for (const c of CLOTHES) {
      const doc = glb(fileOf(c.id, 'mesh')).doc as unknown as { meshes: Array<{ extras?: unknown }> };
      const mask = readBodyMask(doc.meshes[0]!.extras);
      assert.ok(mask, `${c.id}: no body mask`);
      const body = glb(join(AVATARS, `${c.sex}.glb`)).doc as unknown as { accessors: Array<{ count: number }>; meshes: Array<{ primitives: Array<{ indices: number }> }> };
      const triangles = body.accessors[body.meshes[0]!.primitives[0]!.indices]!.count / 3;
      assert.equal(mask!.count, triangles, c.id);
      const index = new Uint32Array(triangles * 3).map((_, i) => i);
      const kept = maskBodyIndex(index, mask!);
      assert.ok(kept, c.id);
      const hidden = triangles - kept!.length / 3;
      // a top hides part of the torso, a bottom part of the legs, shoes the feet, hair part of the scalp: never most of the body
      const [lo, hi] = c.covers ? [0.2, 0.9] : HIDDEN_SHARE[c.slot];
      assert.ok(hidden >= triangles * lo && hidden < triangles * hi, `${c.id}: ${hidden} of ${triangles} hidden`);
    }
  });
  it('every vertex has valid joints and weights that add up to one, and lies on the body (not beside it)', () => {
    for (const c of CLOTHES) {
      const file = fileOf(c.id, 'mesh');
      const joints = attribute(file, 'JOINTS_0');
      const weights = attribute(file, 'WEIGHTS_0');
      for (let i = 0; i < joints.count; i += 1) {
        let sum = 0;
        for (let k = 0; k < 4; k += 1) {
          sum += weights.values[i * 4 + k]!;
          assert.ok(joints.values[i * 4 + k]! < 52, `${c.id}: joint index`);
        }
        assert.ok(Math.abs(sum - 1) < 0.01, `${c.id}: weights of vertex ${i} add up to ${sum}`);
      }
      const p = attribute(file, 'POSITION');
      let minY = Infinity;
      let maxY = -Infinity;
      let maxX = 0;
      for (let i = 0; i < p.count; i += 1) {
        minY = Math.min(minY, p.values[i * 3 + 1]!);
        maxY = Math.max(maxY, p.values[i * 3 + 1]!);
        maxX = Math.max(maxX, Math.abs(p.values[i * 3]!));
      }
      const r = rangeOf(c);
      assert.ok(minY > r.minY && maxY < r.maxY && maxX < r.maxX, `${c.id}: y ${minY}..${maxY}, |x| <= ${maxX}`);
    }
  });
});

describe('the body mask of a garment (runtime/bodyMask.ts)', () => {
  it('decodes base64 like the standard does', () => {
    assert.deepEqual([...decodeBase64(Buffer.from([0, 1, 2, 250, 255, 7, 9]).toString('base64'))], [0, 1, 2, 250, 255, 7, 9]);
    assert.deepEqual([...decodeBase64('')], []);
  });
  it('leaves out exactly the triangles whose bit is set (lowest bit first) and keeps the index type', () => {
    const index = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]); // 9 triangles
    const mask = { count: 9, mask: Buffer.from([0b00000101, 0b1]).toString('base64') }; // triangles 0, 2 and 8
    const kept = maskBodyIndex(index, mask)!;
    assert.ok(kept instanceof Uint16Array);
    assert.deepEqual([...kept], [3, 4, 5, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
  });
  it('a mask for another body, a short mask or malformed extras draw the whole body', () => {
    const index = new Uint32Array(30);
    assert.equal(maskBodyIndex(index, { count: 9, mask: 'AA==' }), null);
    assert.equal(maskBodyIndex(index, { count: 10, mask: '' }), null);
    for (const bad of [null, undefined, {}, { hidesBodyTriangles: [[0, 4]] }, { hidesBodyTriangles: { count: '10', mask: 'AA' } }, { hidesBodyTriangles: { count: 0, mask: '' } }]) assert.equal(readBodyMask(bad), null);
    assert.deepEqual(readBodyMask({ hidesBodyTriangles: { count: 10, mask: 'AAA=' } }), { count: 10, mask: 'AAA=' });
  });
});

describe('several garments at once (runtime/bodyMask.ts)', () => {
  it('encodes base64 like the standard does', () => {
    for (const bytes of [[], [1], [1, 2], [1, 2, 3], [0, 255, 128, 7, 9, 200, 33]]) assert.equal(encodeBase64(new Uint8Array(bytes)), Buffer.from(bytes).toString('base64'));
  });
  it('the body under all worn garments is left out (the union of their masks); a mask for another body is skipped', () => {
    const index = new Uint32Array(27).map((_, i) => i); // 9 triangles
    const a = { count: 9, mask: Buffer.from([0b00000011, 0]).toString('base64') }; // 0, 1
    const b = { count: 9, mask: Buffer.from([0b00000110, 1]).toString('base64') }; // 1, 2, 8
    const other = { count: 10, mask: Buffer.from([0xff, 0xff]).toString('base64') };
    const kept = maskBodyIndexAll(index, [a, b, other])!;
    assert.deepEqual([...kept], [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
    assert.equal(maskBodyIndexAll(index, [other]), null);
    assert.equal(maskBodyIndexAll(index, []), null);
  });
  it('a garment says how its pictures lie (repeating knit or one painted picture); anything else reads as the knit', () => {
    assert.equal(readGarmentLook({}), null);
    assert.equal(readGarmentLook(null), null);
    assert.deepEqual(readGarmentLook({ garmentLook: { wrap: 'clamp', roughness: 0.6, metalness: 0.1 } }), { wrap: 'clamp', roughness: 0.6, metalness: 0.1 });
    assert.deepEqual(readGarmentLook({ garmentLook: { wrap: 'x', roughness: 7, metalness: 'no' } }), { wrap: 'repeat', roughness: 1, metalness: 0 });
    assert.deepEqual(readGarmentLook({ garmentLook: { wrap: 'clamp', roughness: 0.7, metalness: 0, alphaTest: 0.4, hem: 0.12 } }), { wrap: 'clamp', roughness: 0.7, metalness: 0, alphaTest: 0.4, hem: 0.12 });
    assert.deepEqual(readGarmentLook({ garmentLook: { wrap: 'clamp', roughness: 0.7, metalness: 0, alphaTest: 2, hem: 'x' } }), { wrap: 'clamp', roughness: 0.7, metalness: 0 });
    assert.deepEqual(DEFAULT_GARMENT_LOOK, { wrap: 'repeat', roughness: 0.95, metalness: 0 });
  });
});

describe('shoes under trousers and pictures nobody wears', () => {
  it('a boot keeps only the triangles that reach below the hem', () => {
    const y = [0, 0.1, 0.2, 0.3, 0.4];
    const index = new Uint16Array([0, 1, 2, 1, 2, 3, 2, 3, 4]);
    const kept = indexBelow(index, (v) => y[v]!, 0.15)!;
    assert.ok(kept instanceof Uint16Array);
    assert.deepEqual([...kept], [0, 1, 2, 1, 2, 3]);
    assert.equal(indexBelow(index, (v) => y[v]!, 1), null, 'nothing to leave out');
  });
  it('a picture is freed when its last wearer goes, not before, and once', () => {
    let freed = 0;
    const picture = { dispose: () => void (freed += 1) };
    const a = holdTextures([picture]);
    const b = holdTextures([picture]);
    a();
    a();
    assert.equal(freed, 0);
    b();
    assert.equal(freed, 1);
    holdTextures([picture])();
    assert.equal(freed, 2, 'worn again later');
  });
  // the skin and the wings were forgotten until 2027-01-02: every 3D view that had shown an avatar stayed in memory
  it('a figure gives back every picture it has loaded: skin, head, garments and wings', () => {
    const held = /const pictures: THREE\.Texture\[\] = (.+);/.exec(readFileSync(join(ROOT, 'src/features/avatar/creator3d/runtime/avatarRig.ts'), 'utf8'))?.[1] ?? '';
    for (const p of ['base', 'normal', 'mr', '...headFiles.own', 'wingFiles.base', 'wingFiles.normal', 'wingFiles.mr']) assert.ok(held.includes(p), p);
  });
});

describe('the old models and animations are gone', () => {
  it('no avatar-creator, avatar-stylized or characters assets remain', () => {
    for (const dir of ['avatar-creator', 'avatar-stylized', 'characters']) assert.ok(!existsSync(join(ROOT, 'assets', dir)), dir);
  });
  const glbs = (dir: string): string[] => {
    const found: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.glb')) found.push(p.slice(ROOT.length + 1));
      }
    };
    walk(dir);
    return found.sort();
  };
  it('the only GLB files under assets/ are the five of the avatars (two bodies, the movements, the movements for two, those of the café\'s barista), their bodies and heads as drawn, the registered garments and wings (plus the Okey, racing and arcade game folders, the venues and the homes)', () => {
    const found = glbs(join(ROOT, 'assets')).filter((p) => !/^assets\/(okey|racing|games|venues|homes)\//.test(p));
    assert.deepEqual(found, ['assets/avatars/clips.glb', 'assets/avatars/pairs.glb', 'assets/avatars/staff.glb', ...readdirSync(join(AVATARS, 'clothes')).filter((f) => f.endsWith('.glb')).map((f) => `assets/avatars/clothes/${f}`), ...SEXES.map((sex) => `assets/avatars/bodies/${sex}.glb`), ...[...SEXES, ...FACE_IDS].map((id) => `assets/avatars/heads/${id}.glb`), ...WING_IDS.map((id) => `assets/avatars/wings/${id}.glb`), 'assets/avatars/female.glb', 'assets/avatars/male.glb'].sort());
  });
  it('the homes hold furniture only: no skeleton, no animation, and every model is a piece of the collection or one of the two cars', () => {
    const own = [...Object.keys(JSON.parse(readFileSync(join(ROOT, 'tools/homes/collection.json'), 'utf8')) as object), 'coupe', 'supercar'].sort();
    const found = glbs(join(ROOT, 'assets', 'homes'));
    assert.deepEqual(found, own.map((id) => `assets/homes/models/${id}.glb`).sort());
    for (const p of found) {
      const b = readFileSync(join(ROOT, p));
      const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { skins?: unknown[]; animations?: unknown[] };
      assert.ok(!json.skins?.length && !json.animations?.length, p);
    }
    assert.ok(existsSync(join(ROOT, 'assets/homes/THIRD_PARTY.md')));
  });
  it('the venues hold buildings and furniture only (no skeleton, no animation: no other character), every outside model listed with its licence', () => {
    const credits = readFileSync(join(ROOT, 'ASSET_CREDITS.md'), 'utf8');
    for (const p of glbs(join(ROOT, 'assets', 'venues'))) {
      const b = readFileSync(join(ROOT, p));
      const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { skins?: unknown[]; animations?: unknown[] };
      assert.ok(!j.skins?.length && !j.animations?.length, `${p} has a skeleton or an animation`);
      const model = /^assets\/venues\/models\/(.+)\.glb$/.exec(p)?.[1];
      if (model) assert.ok(credits.includes(`| \`${model}\` |`), `${p} is not in ASSET_CREDITS.md (node tools/venues/credits.mjs)`);
    }
  });
  it('the arcade games have only the listed models (characters only in Körebe and Hangisi Sahte: a girl and a boy of the owner each; the big heads of Kafa Topu are made in this repository), each with its licence', () => {
    const found = glbs(join(ROOT, 'assets', 'games'));
    assert.deepEqual(found, [...['clips', 'isles', 'lobby'].map((n) => `assets/games/balloons/${n}.glb`), ...['candy', 'pirate', 'space'].map((n) => `assets/games/balloons${n}/isles.glb`), 'assets/games/chess/chess.glb', ...['clips', 'lobby', 'town'].map((n) => `assets/games/copsrobbers/${n}.glb`), 'assets/games/dodgeball/clips.glb', 'assets/games/dodgeball/hall.glb', 'assets/games/dodgeball/lobby.glb', ...['beach', 'ice', 'roof'].flatMap((m) => ['court', 'far', 'near'].map((n) => `assets/games/dodgeball${m}/${n}.glb`)), ...['clips', 'dragon', 'far', 'lobby', 'near'].map((n) => `assets/games/dragon/${n}.glb`), ...['clock', 'kraken', 'temple'].flatMap((m) => ['far', 'guard', 'near'].map((n) => `assets/games/dragon${m}/${n}.glb`)), 'assets/games/estate/estate.glb', 'assets/games/giantball/cars.glb', 'assets/games/giantball/lobby.glb', 'assets/games/giantball/street.glb', ...['harbor', 'moon', 'winter'].flatMap((m) => ['ground', 'walls'].map((n) => `assets/games/giantball${m}/${n}.glb`)), 'assets/games/golf/golf.glb', 'assets/games/headball/ball.glb', 'assets/games/headball/body.glb',
      ...['beard', 'bunny', 'cap', 'crown', 'curly', 'mohawk', 'party', 'ponytail', 'robot', 'short', 'viking'].map((n) => `assets/games/headball/heads/${n}.glb`), ...['roof', 'snow', 'street'].flatMap((p) => ['far', 'near'].map((n) => `assets/games/headball${p}/${n}.glb`)), ...['boy', 'boy_clips', 'boy_low', 'girl', 'girl_clips', 'girl_low', 'lobby', 'school', 'things'].map((n) => `assets/games/hideseek/${n}.glb`), ...['museum', 'toyshop'].flatMap((m) => ['place', 'things'].map((n) => `assets/games/hideseek${m}/${n}.glb`)),
      ...['boy', 'boy_clips', 'boy_low', 'girl', 'girl_clips', 'girl_low', 'hall', 'lobby'].map((n) => `assets/games/korebe/${n}.glb`), 'assets/games/pool/pool.glb', 'assets/games/starship/lobby.glb', 'assets/games/starship/ship.glb', ...['polar', 'submarine'].map((m) => `assets/games/starship${m}/place.glb`)]);
    const licence = readFileSync(join(ROOT, 'assets', 'games', 'THIRD_PARTY.md'), 'utf8');
    for (const p of found) assert.ok(licence.includes(`\`${p.replace('assets/games/', '')}\``), `${p} is not in assets/games/THIRD_PARTY.md`);
  });
  it('Okey has no model at all (its table is flat: no chairs, no people), its one picture is listed with its licence', () => {
    assert.deepEqual(glbs(join(ROOT, 'assets', 'okey')), [], 'docs/OKEY-TABLE.md');
    const found = ['assets/okey/ornament.png'];
    const licence = readFileSync(join(ROOT, 'assets', 'okey', 'THIRD_PARTY.md'), 'utf8');
    for (const p of found) assert.ok(licence.includes(`\`${p.replace('assets/okey/', '')}\``), `${p} is not in assets/okey/THIRD_PARTY.md`);
  });
  it('SocialHub Racing has its five cars and its scenery, no character model, each listed with its licence', () => {
    const found = glbs(join(ROOT, 'assets', 'racing'));
    const licence = readFileSync(join(ROOT, 'assets', 'racing', 'THIRD_PARTY.md'), 'utf8');
    assert.equal(found.filter((p) => p.startsWith('assets/racing/cars/')).length, 5, 'five cars');
    for (const p of found) assert.ok(licence.includes(`\`${p.replace('assets/racing/', '')}\``), `${p} is not in assets/racing/THIRD_PARTY.md`);
  });
});
