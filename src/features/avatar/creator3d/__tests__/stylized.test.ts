import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { asStylized, createDefaultCreatorConfig, createStylizedConfig, normalizeCreatorConfig, randomStylizedConfig, serializeCreatorConfig, switchStylizedSex } from '../engine/config.ts';
import {
  FACE_CONTROLS,
  REQUIRED_SLOTS,
  STYLIZED_EYES,
  STYLIZED_HAIR_COLORS,
  STYLIZED_PALETTE,
  STYLIZED_SKINS,
  STYLIZED_SLOTS,
  decodeBase64,
  defaultStylizedLook,
  faceInfluence,
  hiddenBodyTriangles,
  normalizeStylizedLook,
  randomStylizedLook,
  serializeStylizedLook,
  setFace,
  setItemColor,
  stylizedData,
  stylizedHeightCm,
  stylizedItemsFor,
  visibleBodyIndex,
  wear,
  wearsHat,
  wornItems,
} from '../engine/stylized.ts';
import { seededRandom } from '../engine/config.ts';
import { framing } from '../engine/camera.ts';
import { SEXES, type Sex } from '../engine/types.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const ids = (sex: Sex) => stylizedData(sex).items.map((i) => i.id);

describe('stylized catalogue: men and women have their own items', () => {
  it('male hair, jewellery and accessories are not female ones and vice versa (shared basics excepted)', () => {
    const shared = new Set(['tee', 'sneakers', 'glasses', 'sunglasses']);
    const male = new Set(ids('male'));
    const female = new Set(ids('female'));
    for (const id of male) if (!shared.has(id)) assert.ok(!female.has(id), `male-only item also on the female body: ${id}`);
    for (const id of ['cargo_pants', 'hair_short', 'hair_messy', 'hair_swept', 'chain', 'watch', 'cap']) assert.ok(male.has(id), id);
    for (const id of ['skirt', 'hair_long', 'hair_bob', 'hair_bun', 'pendant', 'hoops', 'bangle']) assert.ok(female.has(id), id);
  });
  it('the male default bottom is the cargo trousers', () => {
    assert.equal(defaultStylizedLook('male').worn.bottom, 'cargo_pants');
  });
  it('every item has a slot, palette colours and a default among them; every file it needs exists', () => {
    for (const sex of SEXES) {
      for (const it of stylizedData(sex).items) {
        assert.ok(STYLIZED_SLOTS.includes(it.slot), `${sex}/${it.id} slot`);
        assert.ok(it.colors.length > 0 && it.colors.includes(it.default), `${sex}/${it.id} default colour`);
        for (const c of it.colors) assert.ok(STYLIZED_PALETTE[c], `${sex}/${it.id} colour ${c}`);
        for (const f of [`${it.id}.glb`, `${it.id}_d.jpg`, `${it.id}_n.jpg`]) assert.ok(existsSync(join(ROOT, 'assets', 'avatar-stylized', sex, 'items', f)), `${sex}/${f}`);
      }
      for (const f of ['body.glb', 'body.jpg', 'mask.png', 'brows.png']) assert.ok(existsSync(join(ROOT, 'assets', 'avatar-stylized', sex, f)), `${sex}/${f}`);
      assert.ok(existsSync(join(ROOT, 'assets', 'avatar-creator', sex, 'anims.glb')), `${sex}/anims.glb`);
    }
  });
  it('the generated asset table lists every item of the data table', () => {
    const src = readFileSync(join(ROOT, 'src', 'features', 'avatar', 'creator3d', 'runtime', 'stylizedAssets.ts'), 'utf8');
    for (const sex of SEXES) for (const id of ids(sex)) assert.ok(src.includes(`avatar-stylized/${sex}/items/${id}.glb`), `${sex}/${id}`);
  });
  it('height is fixed per body and plausible', () => {
    for (const sex of SEXES) {
      const h = stylizedHeightCm(sex);
      assert.ok(h > 150 && h < 200, `${sex} ${h}`);
    }
  });
});

describe('stylized look: reading, writing and edits', () => {
  it('garbage and foreign ids become a valid look (required slots always filled)', () => {
    for (const sex of SEXES) {
      const other: Sex = sex === 'male' ? 'female' : 'male';
      const look = normalizeStylizedLook({ skin: 'neon', eyes: 7, face: { eyeSize: 400, jawWidth: -3, nope: 1 }, worn: { hair: stylizedItemsFor(other, 'hair')[0]!.id, top: 'x' }, colors: { tee: 'gold' } }, sex);
      assert.equal(look.skin, defaultStylizedLook(sex).skin);
      assert.equal(look.face.eyeSize, 100);
      assert.equal(look.face.jawWidth, 0);
      assert.equal(look.worn.hair, undefined, 'the other sex hair style is refused');
      for (const slot of REQUIRED_SLOTS) assert.ok(look.worn[slot], `${sex} ${slot}`);
      assert.deepEqual(look.colors, {}, 'a colour the item does not offer is dropped');
      assert.deepEqual(normalizeStylizedLook(null, sex), defaultStylizedLook(sex));
    }
  });
  it('round trip through serialize and normalize keeps the look', () => {
    for (const sex of SEXES) {
      for (let seed = 1; seed < 40; seed++) {
        const look = randomStylizedLook(sex, seededRandom(seed));
        const back = normalizeStylizedLook(JSON.parse(JSON.stringify(serializeStylizedLook(look, sex))), sex);
        assert.deepEqual(back.worn, look.worn);
        assert.deepEqual(back.face, look.face);
        assert.equal(back.skin, look.skin);
        assert.equal(back.hairColor, look.hairColor);
        for (const [k, v] of Object.entries(look.colors)) assert.equal(back.colors[k] ?? stylizedData(sex).items.find((i) => i.id === k)!.default, v);
      }
    }
  });
  it('random looks use only the items, skins, eyes and hair colours of that sex', () => {
    for (const sex of SEXES) {
      const own = new Set(ids(sex));
      for (let seed = 1; seed < 60; seed++) {
        const look = randomStylizedLook(sex, seededRandom(seed));
        for (const id of Object.values(look.worn)) assert.ok(own.has(id!), `${sex} ${id}`);
        assert.ok(STYLIZED_SKINS.some((s) => s.id === look.skin));
        assert.ok(STYLIZED_EYES.some((s) => s.id === look.eyes));
        assert.ok(STYLIZED_HAIR_COLORS.includes(look.hairColor));
        for (const slot of REQUIRED_SLOTS) assert.ok(look.worn[slot]);
        for (const k of FACE_CONTROLS) assert.ok(look.face[k] >= 0 && look.face[k] <= 100);
      }
    }
  });
  it('wear: other slot or other sex refused, top and bottom cannot be taken off, null removes optional items', () => {
    const look = defaultStylizedLook('male');
    assert.equal(wear(look, 'male', 'bottom', 'cargo_shorts').worn.bottom, 'cargo_shorts');
    assert.equal(wear(look, 'male', 'bottom', 'skirt'), look);
    assert.equal(wear(look, 'male', 'top', 'cargo_shorts'), look);
    assert.equal(wear(look, 'male', 'top', null), look);
    assert.equal(wear(look, 'male', 'hair', null).worn.hair, undefined);
    const capped = wear(look, 'male', 'head', 'cap');
    assert.ok(wearsHat(capped));
    assert.deepEqual(
      wornItems(capped, 'male').map((i) => i.slot),
      STYLIZED_SLOTS.filter((s) => capped.worn[s]),
    );
  });
  it('colours and face controls are checked and clamped', () => {
    const look = defaultStylizedLook('female');
    assert.equal(setItemColor(look, 'female', 'skirt', 'not-a-colour'), look);
    const skirt = stylizedData('female').items.find((i) => i.id === 'skirt')!;
    const other = skirt.colors.find((c) => c !== skirt.default)!;
    assert.equal(setItemColor(look, 'female', 'skirt', other).colors.skirt, other);
    assert.equal(setFace(look, 'eyeSize', 250).face.eyeSize, 100);
    assert.equal(faceInfluence(50), 0);
    assert.equal(faceInfluence(100), 1);
    assert.equal(faceInfluence(0), -1);
  });
});

describe('stylized body triangles hidden under clothes', () => {
  it('base64 decoding matches Node', () => {
    for (const bytes of [[], [0], [255, 1], [1, 2, 3], [9, 8, 7, 6, 5]]) {
      const s = Buffer.from(bytes).toString('base64');
      assert.deepEqual([...decodeBase64(s)], bytes);
    }
  });
  it('bit sets are little-endian per byte and items combine', () => {
    const tri = 12;
    const a = { hide: Buffer.from([0b00000101, 0]).toString('base64') };
    const b = { hide: Buffer.from([0, 0b00001000]).toString('base64') };
    const hidden = hiddenBodyTriangles([a, b] as never, tri);
    assert.deepEqual([...hidden], [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    const full = Array.from({ length: tri * 3 }, (_, i) => i);
    const vis = visibleBodyIndex(full, hidden);
    assert.equal(vis.length, (tri - 3) * 3);
    assert.equal(vis[0], 3);
  });
  it('trousers hide part of the real body and leave most of it', () => {
    const body = stylizedData('male').body;
    const pants = stylizedData('male').items.find((i) => i.id === 'cargo_pants')!;
    const hidden = hiddenBodyTriangles([pants], body.triangles);
    const n = hidden.reduce((s, v) => s + v, 0);
    assert.ok(n > body.triangles * 0.05 && n < body.triangles * 0.6, `${n} of ${body.triangles}`);
  });
});

describe('stylized creator config', () => {
  it('a stylized config survives storage and keeps the fixed height', () => {
    for (const sex of SEXES) {
      const c = randomStylizedConfig(sex, 7);
      const back = normalizeCreatorConfig(JSON.parse(JSON.stringify(serializeCreatorConfig(c))));
      assert.ok(back.stylized);
      assert.deepEqual(back.stylized.worn, c.stylized!.worn);
      assert.equal(back.heightCm, stylizedHeightCm(sex));
    }
  });
  it('a classic look opens as the stylized default; switching sex keeps skin, eyes and hair colour', () => {
    const old = createDefaultCreatorConfig('male');
    assert.equal(old.stylized, undefined);
    assert.deepEqual(asStylized(old).stylized, defaultStylizedLook('male'));
    assert.equal(serializeCreatorConfig(old).stylized, undefined);
    const m = createStylizedConfig('male');
    const tinted = { ...m, stylized: { ...m.stylized!, skin: 'deep', eyes: 'green', hairColor: 'hair_ginger' } };
    const f = switchStylizedSex(tinted, 'female');
    assert.equal(f.sex, 'female');
    assert.equal(f.stylized!.skin, 'deep');
    assert.equal(f.stylized!.eyes, 'green');
    assert.equal(f.stylized!.hairColor, 'hair_ginger');
    assert.equal(f.stylized!.worn.bottom, 'skirt');
  });
});

describe('stylized texts in English and Turkish', () => {
  const both = (key: string) => {
    assert.ok(rawMessage('en', key), `en missing: ${key}`);
    assert.ok(rawMessage('tr', key), `tr missing: ${key}`);
  };
  it('every item, colour, skin, eye, brow, slot and face control', () => {
    for (const sex of SEXES) {
      for (const it of stylizedData(sex).items) {
        both(`avatarCreator.stylized.item.${it.id}`);
        both(`avatarCreator.stylized.slot.${it.slot}`);
        for (const c of it.colors) both(`avatarCreator.stylized.color.${c}`);
      }
      for (const b of stylizedData(sex).body.browShapes) both(`avatarCreator.stylized.brow.${b}`);
    }
    for (const id of Object.keys(STYLIZED_PALETTE)) both(`avatarCreator.stylized.color.${id}`);
    for (const s of STYLIZED_SKINS) both(`avatarCreator.stylized.skin.${s.id}`);
    for (const s of STYLIZED_EYES) both(`avatarCreator.stylized.eye.${s.id}`);
    for (const k of FACE_CONTROLS) both(`avatarCreator.stylized.face.${k}`);
    for (const c of ['skin', 'hair', 'face', 'eyes', 'brows', 'top', 'bottom', 'shoes', 'jewellery', 'accessories']) both(`avatarCreator.stylized.cat.${c}`);
  });
});

describe('stylized face framing', () => {
  it('stands further back and a little lower for the big-headed stylized bodies', () => {
    const plain = framing('face', 1.7, 35, 0.5);
    const big = framing('face', 1.7, 35, 0.5, true);
    assert.ok(big.distance > plain.distance * 1.5);
    assert.ok(big.targetY < plain.targetY);
    assert.deepEqual(framing('full', 1.7, 35, 0.5, true), framing('full', 1.7, 35, 0.5));
  });
});
