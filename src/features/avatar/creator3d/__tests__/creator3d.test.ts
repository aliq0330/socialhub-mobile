import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  BROW_NONE,
  BROW_STYLES,
  CLASSIC_BROW,
  REALISTIC_SKIN,
  CREATOR_CONFIG_MAX_BYTES,
  applyBodyPreset,
  applyFacePreset,
  createDefaultCreatorConfig,
  creatorConfigBytes,
  creatorConfigsEqual,
  normalizeCreatorConfig,
  randomCreatorConfig,
  serializeCreatorConfig,
  setMorph,
  skinTexturesFor,
  switchSex,
  validateCreatorConfig,
} from '../engine/config.ts';
import { CREATOR_CLIPS, EXPRESSIONS, EXPRESSION_IDS, blinkWeight } from '../engine/expressions.ts';
import { canRedo, canUndo, commit, createHistory, redo, undo } from '../engine/history.ts';
import { applyShapes, decodeShapes, estimateHeight, followBody, heightRangeCm, inflateRestPositions, jointOffsets, maskFromRuns, sliderWeights, targetWeights, tuckRestPositions, visibleTriangles } from '../engine/morphEngine.ts';
import { BEARD_SHADE, IRIS_UV, SCALP_SHADE_HAIR, freckleRegion, irisScale, scalpMask } from '../engine/skinDetails.ts';
import { EYE_COLORS } from '../engine/palettes.ts';
import { BODY_PRESETS, CREATOR_CATEGORIES, FACE_PRESETS, FACE_SHAPE_MORPHS, HEAD_SHAPE_MORPHS, SCAN_FACE_MORPHS, SLIDERS, morphIdsFor, slidersFor } from '../engine/sliders.ts';
import { SEXES, type CreatorManifest, type Sex } from '../engine/types.ts';
import { NEEDS_OUTER, OUTER_CLASHES, TUCK_KEEP, UNDER_TOP_ITEM, bottomWaistShows, coverMaskFor, dilateMask, equip, fixOutfit, hiddenBodyMask, itemsForSlot, tuckMaskFor, underwearVisible, visibleItemTriangles, wornItems } from '../engine/wardrobe.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const dir = (sex: Sex) => join(ROOT, 'assets', 'avatar-creator', sex);
const manifests = Object.fromEntries(SEXES.map((s) => [s, JSON.parse(readFileSync(join(dir(s), 'manifest.json'), 'utf8')) as CreatorManifest])) as Record<Sex, CreatorManifest>;
const shapesBuffer = (sex: Sex): ArrayBuffer => {
  const b = readFileSync(join(dir(sex), 'shapes.bin'));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('baked base models (assets/avatar-creator)', () => {
  for (const sex of SEXES) {
    const m = manifests[sex];
    it(`${sex}: every file the manifest names exists`, () => {
      for (const f of ['base.glb', 'anims.glb', 'shapes.bin', 'manifest.json']) assert.ok(existsSync(join(dir(sex), f)), f);
      for (const [id, item] of Object.entries(m.items)) assert.ok(existsSync(join(dir(sex), item.file)), id);
      for (const mat of Object.values(m.materials)) if (mat.texture) assert.ok(existsSync(join(dir(sex), 'textures', mat.texture)), mat.texture);
      for (const group of Object.values(m.variants)) for (const f of Object.values(group)) if (f) assert.ok(existsSync(join(dir(sex), 'textures', f)), f);
    });
    it(`${sex}: complete adult anatomy parts, a game skeleton and facial blend shapes`, () => {
      for (const p of ['body', 'eyes', 'brows', 'lashes', 'mouth', 'underwear'] as const) assert.ok((m.parts[p]?.vertexCount ?? 0) > 0, p);
      assert.ok(m.parts.body!.vertexCount > 10000, 'medium-detail body');
      for (const j of ['Hips', 'Head', 'Jaw', 'LeftEye', 'RightEye', 'LeftHandIndex1', 'RightFoot']) assert.ok(m.joints.includes(j), j);
      for (const s of ['eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'mouthSmile']) assert.ok(m.faceShapes.includes(s), s);
    });
    it(`${sex}: every slider and face shape has a real morph target that moves vertices`, () => {
      for (const id of morphIdsFor(sex)) {
        const morph = m.morphs[id];
        assert.ok(morph, `missing morph ${id}`);
        const moved = Object.values(morph.targets.plus.vertices).reduce((a, b) => a + (b ?? 0), 0);
        assert.ok(moved > 0, `${id}:plus moves nothing`);
        if (morph.kind !== 'unipolar') {
          const minus = Object.values(morph.targets.minus!.vertices).reduce((a, b) => a + (b ?? 0), 0);
          assert.ok(minus > 0, `${id}:minus moves nothing`);
        }
      }
    });
    it(`${sex}: shapes.bin matches the manifest and decodes`, () => {
      const decoded = decodeShapes(shapesBuffer(sex), m.shapes.entries);
      const body = decoded.get('body')!;
      assert.ok(body.length > 100);
      const n = m.parts.body!.vertexCount;
      for (const s of body) for (const i of s.indices) assert.ok(i < n);
    });
    it(`${sex}: the height macro really changes the measured height and moves the bones`, () => {
      const h = m.morphs.height!.targets;
      assert.ok(h.plus.height > m.baseHeight + 0.2 && h.minus!.height < m.baseHeight - 0.2);
      assert.ok(Object.keys(h.plus.joints).includes('LeftLeg'));
    });
    it(`${sex}: clips are baked`, () => {
      for (const c of CREATOR_CLIPS) assert.ok(m.clips.includes(c), c);
    });
    it(`${sex}: brow styles, eye colours and skins are real pictures`, () => {
      for (const b of BROW_STYLES) assert.ok(m.variants.brows[b], b);
      for (const e of EYE_COLORS) assert.ok(m.variants.eyes[e.id], e.id);
      for (const s of skinTexturesFor(sex)) assert.ok(m.variants.skins[s], s);
    });
  }
  it('the two bodies are separate anatomies, not a scaled copy', () => {
    assert.notEqual(manifests.male.parts.body!.vertexCount === manifests.female.parts.body!.vertexCount && manifests.male.baseHeight === manifests.female.baseHeight, true);
    assert.ok(manifests.female.morphs.breastSize && !manifests.male.morphs.breastSize);
  });
});

describe('MorphTargetEngine', () => {
  const m = manifests.male;
  it('slider values become plus/minus target weights', () => {
    const w = sliderWeights({ morphs: { noseWidth: 0.5, jawAngle: -0.25, faceOval: 1, nope: 1 } }, m);
    assert.equal(w.get('noseWidth:plus'), 0.5);
    assert.equal(w.get('jawAngle:minus'), 0.25);
    assert.equal(w.get('faceOval:plus'), 1);
    assert.equal(w.size, 3);
  });
  it('the height is solved so the whole body reaches the wanted centimetres, within range', () => {
    const config = createDefaultCreatorConfig('male');
    for (const cm of [160, 176, 195]) {
      const w = targetWeights({ ...config, heightCm: cm }, m);
      assert.ok(Math.abs(estimateHeight(w, m) * 100 - cm) < 0.6, `${cm}`);
    }
    // other sliders change the height; the solve compensates
    const legs = { ...config, morphs: { ...config.morphs, upperLegLength: 1 }, heightCm: 180 };
    assert.ok(Math.abs(estimateHeight(targetWeights(legs, m), m) * 100 - 180) < 0.6);
    const range = heightRangeCm(config, m);
    assert.ok(range.min <= 150 && range.max >= 210, JSON.stringify(range));
  });
  it('applies real deltas: the nose changes and the feet do not', () => {
    const decoded = decodeShapes(shapesBuffer('male'), m.shapes.entries).get('body')!;
    const n = m.parts.body!.vertexCount;
    const base = new Float32Array(n * 3);
    const out = new Float32Array(n * 3);
    const applied = applyShapes(base, out, decoded, new Map([['noseWidth:plus', 1]]));
    assert.equal(applied, 1);
    let moved = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!);
      if (d > 1e-4) moved++;
      max = Math.max(max, d);
    }
    assert.ok(moved > 50 && moved < 2000, `moved ${moved}`);
    assert.ok(max > 0.001 && max < 0.02, `max ${max}`);
  });
  it('two morphs on different regions add up without touching each other', () => {
    const decoded = decodeShapes(shapesBuffer('male'), m.shapes.entries).get('body')!;
    const n = m.parts.body!.vertexCount;
    const base = new Float32Array(n * 3);
    const a = new Float32Array(n * 3);
    const b = new Float32Array(n * 3);
    const both = new Float32Array(n * 3);
    applyShapes(base, a, decoded, new Map([['noseWidth:plus', 1]]));
    applyShapes(base, b, decoded, new Map([['calfMuscle:plus', 1]]));
    applyShapes(base, both, decoded, new Map([['noseWidth:plus', 1], ['calfMuscle:plus', 1]]));
    for (let i = 0; i < both.length; i++) assert.ok(Math.abs(both[i]! - (a[i]! + b[i]!)) < 1e-6);
  });
  it('bone offsets follow the weights', () => {
    const j = jointOffsets(new Map([['upperLegLength:plus', 0.5]]), m);
    const full = m.morphs.upperLegLength!.targets.plus.joints.LeftLeg!;
    assert.ok(Math.abs(j.get('LeftLeg')![1] - full[1] * 0.5) < 1e-9);
  });
  it('clothes follow the body (deformation transfer)', () => {
    const bodyBase = new Float32Array([0, 0, 0, 1, 0, 0]);
    const bodyNow = new Float32Array([0, 0.1, 0, 1, 0.3, 0]);
    const out = new Float32Array(3);
    followBody(new Float32Array([0.5, 0, 0.02]), [0, 1, 0, 0], [0.5, 0.5, 0, 0], bodyBase, bodyNow, out);
    assert.deepEqual([...out].map((v) => Math.round(v * 1000) / 1000), [0.5, 0.2, 0.02]);
  });
  it('hidden vertices remove their triangles', () => {
    const mask = maskFromRuns([[2, 1]], 4);
    assert.deepEqual([...visibleTriangles([0, 1, 2, 0, 1, 3], mask)], [0, 1, 3]);
  });
});

describe('wardrobe', () => {
  for (const sex of SEXES) {
    const m = manifests[sex];
    it(`${sex}: every default item exists and is in its slot`, () => {
      const c = createDefaultCreatorConfig(sex);
      const known = { morphs: new Set(Object.keys(m.morphs)), items: new Map(Object.entries(m.items).map(([id, it]) => [id, it.slot] as [string, string])) };
      assert.deepEqual(validateCreatorConfig(c, known), []);
    });
    it(`${sex}: clothes hide the body under them, hair does not`, () => {
      const c = createDefaultCreatorConfig(sex);
      const mask = hiddenBodyMask(wornItems(c, m), m);
      const hidden = mask.reduce((a, b) => a + b, 0);
      assert.ok(hidden > 1000, `hidden ${hidden}`);
      assert.equal(hiddenBodyMask([c.hair.styleId!], m).reduce((a, b) => a + b, 0), 0);
    });
  }
  it('a dress replaces top and bottom, and the female underwear top shows only when the chest is uncovered', () => {
    let c = createDefaultCreatorConfig('female');
    c = equip(c, 'fullBody', 'dress_cocktail');
    assert.equal(c.clothing.top, undefined);
    assert.equal(c.clothing.bottom, undefined);
    assert.ok(!underwearVisible(c));
    assert.ok(!wornItems(c, manifests.female).includes(UNDER_TOP_ITEM));
    c = equip(c, 'fullBody', null);
    assert.ok(wornItems(c, manifests.female).includes(UNDER_TOP_ITEM));
    c = equip(c, 'top', 'top_tee');
    assert.ok(!wornItems(c, manifests.female).includes(UNDER_TOP_ITEM));
  });
  it('the catalogue has the requested families', () => {
    const m = manifests.male;
    assert.ok(itemsForSlot(m, 'hair').length >= 15);
    assert.ok(itemsForSlot(m, 'beard').length >= 3);
    for (const slot of ['top', 'outer', 'bottom', 'shoes', 'hat', 'glasses', 'necklace', 'wrist', 'ring', 'earrings'] as const) assert.ok(itemsForSlot(m, slot).length >= 1, slot);
    assert.ok(itemsForSlot(manifests.female, 'fullBody').length >= 1);
  });
});

describe('garments over garments', () => {
  it('a jacket hides the parts of the shirt under it, a shirt never hides the jacket, hair is never hidden', () => {
    const m = manifests.male;
    const worn = ['bottom_jeans', 'top_dress_shirt', 'outer_blazer', 'hair_short02'];
    const shirtCover = coverMaskFor('top_dress_shirt', worn, m);
    assert.ok(shirtCover && shirtCover.reduce((a, b) => a + b, 0) > 1000);
    assert.equal(coverMaskFor('outer_blazer', worn, m), null);
    assert.equal(coverMaskFor('hair_short02', worn, m), null);
    // the shirt is tucked in: the jeans cover it, it does not cover the jeans; the jacket covers both
    const jeansCover = coverMaskFor('bottom_jeans', worn, m)!;
    assert.ok(jeansCover.reduce((a, b) => a + b, 0) > 1000);
    const tucked = coverMaskFor('top_dress_shirt', ['bottom_jeans', 'top_dress_shirt'], m)!;
    assert.ok(tucked.reduce((a, b) => a + b, 0) > 1000);
    assert.equal(coverMaskFor('bottom_jeans', ['bottom_jeans', 'top_dress_shirt'], m), null);
    assert.ok(coverMaskFor('bottom_jeans', ['bottom_jeans', 'top_shirt'], m));
  });
  it('drops a triangle only when all three corners sit over covered body', () => {
    const index = [0, 1, 2, 2, 1, 3];
    const bind = [5, 0, 0, 0, 6, 0, 0, 0, 7, 0, 0, 0, 9, 0, 0, 0];
    const cover = new Uint8Array(10);
    cover[5] = cover[6] = cover[7] = 1;
    assert.deepEqual([...visibleItemTriangles(index, bind, cover)], [2, 1, 3]);
    assert.deepEqual([...visibleItemTriangles(index, bind, null)], index);
  });
  it('outfit rules: clashing tops are replaced, the shirt-and-tie always comes with a jacket', () => {
    const base = createDefaultCreatorConfig('male');
    const withBlazer = equip(base, 'outer', 'outer_blazer');
    assert.equal(withBlazer.clothing.outer, 'outer_blazer');
    assert.ok(!OUTER_CLASHES.outer_blazer!.includes(withBlazer.clothing.top!));
    const backToTee = equip(withBlazer, 'top', 'top_tee');
    assert.equal(backToTee.clothing.top, 'top_tee');
    assert.equal(backToTee.clothing.outer, undefined);
    const shirt = equip(base, 'top', 'top_dress_shirt');
    assert.equal(shirt.clothing.outer, NEEDS_OUTER.top_dress_shirt);
    const noJacket = equip(shirt, 'outer', null);
    assert.equal(noJacket.clothing.outer, undefined);
    assert.notEqual(noJacket.clothing.top, 'top_dress_shirt');
    assert.equal(fixOutfit(base), base);
    for (let seed = 1; seed < 60; seed++) {
      const r = randomCreatorConfig('female', seed, { hair: [], beard: [], top: itemsForSlot(manifests.female, 'top'), bottom: ['bottom_jeans'], shoes: [] });
      if (r.clothing.top && NEEDS_OUTER[r.clothing.top]) assert.ok(r.clothing.outer, `seed ${seed}`);
    }
  });
});

describe('creator config', () => {
  it('normalize is tolerant and clamps', () => {
    const c = normalizeCreatorConfig({ sex: 'female', morphs: { noseWidth: 5, faceRound: -1, futureMorph: 0.5, 'bad key': 1 }, heightCm: 999, appearance: { skinTint: 'red', hairColor: '#abcdef' }, clothing: { top: 'top_tee', fullBody: 'dress_cocktail' } });
    assert.equal(c.morphs.noseWidth, 1);
    assert.equal(c.morphs.faceRound, undefined);
    assert.equal(c.morphs.futureMorph, 0.5);
    assert.equal(c.heightCm, 215);
    assert.equal(c.appearance.skinTint, '#FFFFFF');
    assert.equal(c.appearance.hairColor, '#ABCDEF');
    assert.equal(c.clothing.top, undefined);
    assert.equal(normalizeCreatorConfig(null).sex, 'male');
  });
  it('round-trips through its stored JSON and stays small', () => {
    const items = { hair: itemsForSlot(manifests.male, 'hair'), beard: itemsForSlot(manifests.male, 'beard'), top: itemsForSlot(manifests.male, 'top'), bottom: itemsForSlot(manifests.male, 'bottom'), shoes: itemsForSlot(manifests.male, 'shoes') };
    const c = randomCreatorConfig('male', 42, items);
    const back = normalizeCreatorConfig(JSON.parse(JSON.stringify(serializeCreatorConfig(c))));
    assert.ok(creatorConfigsEqual(c, back));
    // every slider at full strength still fits the column
    let full = createDefaultCreatorConfig('female');
    for (const s of SLIDERS) full = setMorph(full, s.id, -0.987);
    assert.ok(creatorConfigBytes(full) < CREATOR_CONFIG_MAX_BYTES / 2, String(creatorConfigBytes(full)));
  });
  it('random looks are reproducible and valid', () => {
    const items = { hair: itemsForSlot(manifests.female, 'hair'), beard: [], top: itemsForSlot(manifests.female, 'top'), bottom: itemsForSlot(manifests.female, 'bottom'), shoes: itemsForSlot(manifests.female, 'shoes') };
    const a = randomCreatorConfig('female', 7, items);
    assert.ok(creatorConfigsEqual(a, randomCreatorConfig('female', 7, items)));
    assert.ok(!creatorConfigsEqual(a, randomCreatorConfig('female', 8, items)));
    const m = manifests.female;
    const known = { morphs: new Set(Object.keys(m.morphs)), items: new Map(Object.entries(m.items).map(([id, it]) => [id, it.slot] as [string, string])) };
    assert.deepEqual(validateCreatorConfig(a, known), []);
    assert.equal(a.appearance.eyeColorRight, a.appearance.eyeColorLeft);
  });
  it('presets set real morphs', () => {
    for (const p of Object.values(FACE_PRESETS)) for (const k of Object.keys(p)) assert.ok(manifests.male.morphs[k], k);
    for (const p of Object.values(BODY_PRESETS)) for (const k of Object.keys(p)) assert.ok(manifests.male.morphs[k], k);
    const c = applyFacePreset(applyFacePreset(createDefaultCreatorConfig('male'), 'square'), 'heart');
    assert.equal(c.morphs.faceSquare, undefined);
    assert.equal(c.morphs.faceHeart, 1);
    const b = applyBodyPreset(setMorph(createDefaultCreatorConfig('male'), 'noseWidth', 0.3), 'muscular');
    assert.equal(b.morphs.muscle, 1);
    assert.equal(b.morphs.noseWidth, 0.3);
  });
  it('switching sex keeps shared sliders and drops female-only ones', () => {
    const f = setMorph(setMorph(createDefaultCreatorConfig('female'), 'breastSize', 0.5), 'noseWidth', 0.4);
    const m = switchSex(f, 'male');
    assert.equal(m.morphs.noseWidth, 0.4);
    assert.equal(m.morphs.breastSize, undefined);
    assert.equal(m.baseModel.modelId, 'mh_adult_male');
  });
});

describe('sliders, expressions, history', () => {
  it('slider ids are unique and every category is offered', () => {
    assert.equal(new Set(SLIDERS.map((s) => s.id)).size, SLIDERS.length);
    assert.equal(CREATOR_CATEGORIES.length, 12);
    assert.ok(slidersFor('nose', 'male').length >= 15);
    assert.ok(slidersFor('body', 'female').length > slidersFor('body', 'male').length);
    assert.equal(FACE_SHAPE_MORPHS.length, 7);
  });
  it('expressions only use real blend shapes', () => {
    for (const id of EXPRESSION_IDS) for (const k of Object.keys(EXPRESSIONS[id])) assert.ok(manifests.female.faceShapes.includes(k), k);
    assert.equal(blinkWeight(0.07) > 0.9, true);
    assert.equal(blinkWeight(2), 0);
  });
  it('undo and redo', () => {
    let h = createHistory(1);
    h = commit(h, 2);
    h = commit(h, 2);
    h = commit(h, 3);
    assert.equal(h.past.length, 2);
    h = undo(h);
    assert.equal(h.present, 2);
    assert.ok(canRedo(h));
    h = redo(h);
    assert.equal(h.present, 3);
    h = commit(undo(h), 9);
    assert.ok(!canRedo(h) && canUndo(h));
  });
});

describe('waistband fixes (tuck, lift) and skin details', () => {
  // two triangles sharing an edge: 0-1-2 and 1-3-2; one body vertex per item vertex
  const tris = [0, 1, 2, 1, 3, 2];
  const oneBind = (n: number) => {
    const idx = new Uint16Array(n * 4);
    const w = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) {
      idx[v * 4] = v;
      w[v * 4] = 1;
    }
    return { idx, w };
  };

  it('dilateMask grows a mask one ring per step over shared triangles', () => {
    const m = new Uint8Array([1, 0, 0, 0]);
    assert.deepEqual([...dilateMask(m, tris, 0)], [1, 0, 0, 0]);
    assert.deepEqual([...dilateMask(m, tris, 1)], [1, 1, 1, 0]);
    assert.deepEqual([...dilateMask(m, tris, 2)], [1, 1, 1, 1]);
    assert.deepEqual([...m], [1, 0, 0, 0], 'input untouched');
  });

  it('a tucked garment is pulled to the body only where the body is covered', () => {
    const body = new Float32Array([0, 1, 0, 0, 2, 0]);
    const item = new Float32Array([0, 1, 0.1, 0, 2, 0.1]); // 10 cm in front of each body vertex
    const { idx, w } = oneBind(2);
    const out = tuckRestPositions(item, idx, w, body, new Uint8Array([1, 0]), 0.2);
    assert.ok(Math.abs(out[2]! - 0.02) < 1e-6, 'covered vertex keeps 20 % of its distance');
    assert.equal(out[5], item[5], 'uncovered vertex stays');
    assert.ok(Math.abs(item[2]! - 0.1) < 1e-6, 'input untouched');
    assert.ok(TUCK_KEEP > 0 && TUCK_KEEP < 0.5);
  });

  it('a lifted bottom moves along the body normal by the given distance', () => {
    const normals = new Float32Array([0, 0, 2]); // not unit length on purpose
    const { idx, w } = oneBind(1);
    const out = inflateRestPositions(new Float32Array([1, 1, 1]), idx, w, normals, 0.008);
    assert.deepEqual([...out].map((x) => Math.round(x * 1e6) / 1e6), [1, 1, 1.008]);
  });

  for (const sex of SEXES) {
    const m = manifests[sex];
    it(`${sex}: a tucked top goes into the trousers, other tops and non-bottoms do not`, () => {
      const top = m.items.top_tank ? 'top_tank' : 'top_blouse';
      const mask = tuckMaskFor(top, [top, 'bottom_jeans'], m);
      assert.ok(mask && mask.some((x) => x === 1), 'tuck region under the jeans');
      assert.equal(tuckMaskFor(top, [top], m), null, 'no bottom, nothing to tuck into');
      assert.equal(tuckMaskFor('top_tee', ['top_tee', 'bottom_jeans'], m), null, 'a tee is worn over');
      assert.equal(tuckMaskFor('bottom_jeans', [top, 'bottom_jeans'], m), null);
    });
    it(`${sex}: trousers are lifted off the skin only while their waistband shows`, () => {
      assert.equal(bottomWaistShows('bottom_jeans', ['bottom_jeans'], m), true);
      assert.equal(bottomWaistShows('bottom_jeans', ['top_tank', 'bottom_jeans'], m), true, 'tucked tank');
      assert.equal(bottomWaistShows('bottom_jeans', ['top_tee', 'bottom_jeans'], m), false, 'tee over the waist');
      assert.equal(bottomWaistShows('bottom_jeans', ['top_tank', 'outer_blazer', 'bottom_jeans'], m), false, 'jacket over the waist');
      assert.equal(bottomWaistShows('top_tank', ['top_tank'], m), false, 'only bottoms');
    });
    it(`${sex}: every eye colour on offer has a picture, hazel and amber included`, () => {
      for (const e of EYE_COLORS) assert.ok(m.variants.eyes[e.id], e.id);
      assert.ok(existsSync(join(dir(sex), 'textures', 'eyes_hazel.png')) && existsSync(join(dir(sex), 'textures', 'eyes_amber.png')));
    });
    it(`${sex}: freckles are limited to the face, neck and shoulders`, () => {
      const pos = new Float32Array([0, 0.1, 0, 0, m.baseHeight * 0.83, 0, 0, m.baseHeight, 0]);
      const r = freckleRegion(pos, m.baseHeight);
      assert.equal(r[0], 0);
      assert.ok(r[1]! > 0 && r[1]! < 1);
      assert.equal(r[2], 1);
    });
  }

  it('the scalp shade covers the bound vertices fully and fades one ring out', () => {
    const idx = new Uint16Array([0, 0, 0, 0]);
    const w = new Float32Array([1, 0, 0, 0]);
    const s = scalpMask(idx, w, 4, tris);
    assert.deepEqual([...s], [1, 0.5, 0.5, 0]);
    assert.ok(SCALP_SHADE_HAIR.has('hair_buzz'));
    assert.ok(BEARD_SHADE > 0 && BEARD_SHADE < 1);
  });

  it('iris size maps to a bounded scale and the iris layout is inside the picture', () => {
    assert.equal(irisScale(0), 1);
    assert.equal(irisScale(1), 1.25);
    assert.equal(irisScale(-1), 0.8);
    assert.equal(irisScale(5), 1.25, 'clamped');
    for (const c of [IRIS_UV.a, IRIS_UV.b]) for (const v of c) assert.ok(v > IRIS_UV.radius && v < 1 - IRIS_UV.radius);
  });

  it('new look fields are optional in stored configs and clamped', () => {
    const base = createDefaultCreatorConfig('female');
    const old = JSON.parse(JSON.stringify(base)) as { appearance: Record<string, unknown> };
    delete old.appearance.freckles;
    delete old.appearance.moles;
    delete old.appearance.irisSize;
    const n = normalizeCreatorConfig(old);
    assert.equal(n.appearance.freckles, 0);
    assert.equal(n.appearance.moles, 0);
    assert.equal(n.appearance.irisSize, 0);
    const wild = normalizeCreatorConfig({ ...base, appearance: { ...base.appearance, freckles: 9, moles: -3, irisSize: -7 } });
    assert.deepEqual([wild.appearance.freckles, wild.appearance.moles, wild.appearance.irisSize], [1, 0, -1]);
    const kept = switchSex({ ...base, appearance: { ...base.appearance, freckles: 0.5, irisSize: 0.4 } }, 'male');
    assert.equal(kept.appearance.freckles, 0.5);
    assert.equal(kept.appearance.irisSize, 0.4);
  });

  it('the thinned beards stay inside the mobile budget', () => {
    const items = manifests.male.items;
    assert.ok(items.beard_full!.triangles <= 25000, `beard_full ${items.beard_full!.triangles}`);
    assert.ok(items.beard_goatee!.triangles <= 13000, `beard_goatee ${items.beard_goatee!.triangles}`);
  });
});

describe('realistic face (fitted from a sculpted head)', () => {
  for (const sex of SEXES) {
    it(`${sex}: the fitted head is a unipolar morph that moves the face, eyes, brows, lashes and mouth`, () => {
      const m = manifests[sex].morphs.faceRealistic;
      assert.ok(m, 'faceRealistic missing');
      assert.equal(m.kind, 'unipolar');
      const plus = m.targets.plus!;
      for (const part of ['body', 'eyes', 'brows', 'lashes', 'mouth']) assert.ok((plus.vertices[part] ?? 0) > 0, part);
      for (const j of ['LeftEye', 'RightEye', 'Jaw']) assert.ok(plus.joints[j], j);
      // a head shape, not a body change: the standing height moves by less than 1 cm
      assert.ok(Math.abs(plus.height - manifests[sex].baseHeight) < 0.01, `height ${plus.height}`);
      const body = decodeShapes(shapesBuffer(sex), manifests[sex].shapes.entries).get('body')!.find((e) => e.target === 'faceRealistic:plus');
      assert.ok(body);
      let max = 0;
      for (let i = 0; i < body.indices.length; i++) {
        const p = body.positions;
        max = Math.max(max, Math.hypot(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!) * body.positionScale);
      }
      assert.ok(max > 0.002 && max < 0.02, `largest move ${max} m`);
    });

    it(`${sex}: the realistic skin picture exists and is offered`, () => {
      const file = manifests[sex].variants.skins[REALISTIC_SKIN[sex]];
      assert.ok(file && existsSync(join(dir(sex), 'textures', file)), String(file));
      assert.ok(skinTexturesFor(sex).includes(REALISTIC_SKIN[sex]));
    });

    it(`${sex}: the realistic preset sets the shape, the skin and painted brows; other presets reset the shape`, () => {
      const c = applyFacePreset(createDefaultCreatorConfig(sex), 'realistic');
      assert.equal(c.morphs.faceRealistic, 1);
      assert.equal(c.appearance.skinTexture, REALISTIC_SKIN[sex]);
      assert.equal(c.appearance.browStyle, BROW_NONE);
      const o = applyFacePreset(c, 'oval');
      assert.equal(o.morphs.faceRealistic, undefined);
      assert.equal(o.morphs.faceOval, 1);
    });
  }

  it('head shapes include the fitted one; random looks never pick it', () => {
    assert.deepEqual([...SCAN_FACE_MORPHS], ['faceRealistic']);
    assert.ok(HEAD_SHAPE_MORPHS.includes('faceRealistic'));
    assert.ok(morphIdsFor('male').includes('faceRealistic'));
    const items = { hair: [], beard: [], top: [], bottom: [], shoes: [] };
    for (let seed = 1; seed < 40; seed++) assert.equal(randomCreatorConfig('female', seed, items).morphs.faceRealistic, undefined);
  });

  it('normalize keeps painted brows and the realistic skin, and clamps the fitted shape to 0..1', () => {
    const c = normalizeCreatorConfig({ sex: 'male', morphs: { faceRealistic: -0.5 }, appearance: { browStyle: 'none', skinTexture: 'realistic_male' } });
    assert.equal(c.morphs.faceRealistic, undefined);
    assert.equal(c.appearance.browStyle, BROW_NONE);
    assert.equal(c.appearance.skinTexture, 'realistic_male');
    // a skin of the other sex is not allowed and falls back to the default skin (the realistic one since it became the default)
    assert.equal(normalizeCreatorConfig({ sex: 'female', appearance: { skinTexture: 'realistic_male' } }).appearance.skinTexture, 'realistic_female');
    assert.equal(normalizeCreatorConfig({ sex: 'female', appearance: { skinTexture: 'young_caucasian_male' } }).appearance.skinTexture, 'realistic_female');
  });

  it('new avatars start with the realistic face, and the classic faces, skins and brow cards stay available', () => {
    for (const sex of ['male', 'female'] as const) {
      const d = createDefaultCreatorConfig(sex);
      assert.deepEqual(d.morphs, { faceRealistic: 1 });
      assert.equal(d.appearance.skinTexture, REALISTIC_SKIN[sex]);
      assert.equal(d.appearance.browStyle, BROW_NONE);
      assert.deepEqual(applyFacePreset(d, 'realistic').morphs, d.morphs);
      // a classic face preset from the default also brings back a classic skin and brow cards (the realistic picture only fits its face)
      const oval = applyFacePreset(d, 'oval');
      assert.equal(oval.morphs.faceRealistic, undefined);
      assert.equal(oval.morphs.faceOval, 1);
      assert.equal(oval.appearance.skinTexture, skinTexturesFor(sex)[0]);
      assert.equal(oval.appearance.browStyle, CLASSIC_BROW[sex]);
      // ...but a classic skin and brows the user chose are kept
      const picked = { ...oval, appearance: { ...oval.appearance, skinTexture: skinTexturesFor(sex)[1]!, browStyle: 'eyebrow005' } };
      assert.equal(applyFacePreset(picked, 'round').appearance.skinTexture, skinTexturesFor(sex)[1]);
      assert.equal(applyFacePreset(picked, 'round').appearance.browStyle, 'eyebrow005');
      assert.ok(skinTexturesFor(sex).length > 2, 'classic skins are still offered');
      // a saved classic avatar is not changed by normalize
      const classic = normalizeCreatorConfig({ sex, morphs: { faceOval: 1 }, appearance: { skinTexture: skinTexturesFor(sex)[0], browStyle: CLASSIC_BROW[sex] } });
      assert.deepEqual(classic.morphs, { faceOval: 1 });
      assert.equal(classic.appearance.skinTexture, skinTexturesFor(sex)[0]);
      assert.equal(classic.appearance.browStyle, CLASSIC_BROW[sex]);
    }
  });

  it('switching sex keeps the face kind: realistic stays realistic, a classic skin and brow cards stay classic', () => {
    const real = switchSex(createDefaultCreatorConfig('female'), 'male');
    assert.equal(real.morphs.faceRealistic, 1);
    assert.equal(real.appearance.skinTexture, 'realistic_male');
    assert.equal(real.appearance.browStyle, BROW_NONE);
    const classicFemale = normalizeCreatorConfig({ sex: 'female', morphs: { faceOval: 1 }, appearance: { skinTexture: 'young_caucasian_female', browStyle: 'eyebrow009' } });
    const classicMale = switchSex(classicFemale, 'male');
    assert.equal(classicMale.morphs.faceRealistic, undefined);
    assert.equal(classicMale.appearance.skinTexture, 'young_caucasian_male');
    assert.equal(classicMale.appearance.browStyle, CLASSIC_BROW.male);
  });
});
