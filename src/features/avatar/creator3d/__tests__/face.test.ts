import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { createDefaultCreatorConfig, creatorConfigBytes, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import {
  BROW_COLOR_IDS,
  EYE_COLOR_IDS,
  FACE_GROUPS,
  FACE_SLIDERS,
  LIP_COLOR_IDS,
  SHAPE_SLIDERS,
  cleanFaceValue,
  faceIsAsMade,
  faceLookKey,
  faceShaderParams,
  faceShapeInfluences,
  faceShapeTargets,
  featureAt,
  normalizeFaceValues,
} from '../engine/face.ts';
import { FACE_LANDMARKS } from '../engine/faceLandmarks.ts';
import { SEXES, type Sex } from '../engine/types.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const AVATARS = join(ROOT, 'assets', 'avatars');

/** Rest positions of a body (the 1.9 m model as exported). */
function bodyPositions(sex: Sex): Float32Array {
  const data = readFileSync(join(AVATARS, `${sex}.glb`));
  const jsonLength = data.readUInt32LE(12);
  const doc = JSON.parse(data.toString('utf8', 20, 20 + jsonLength)) as {
    accessors: Array<{ bufferView: number; byteOffset?: number; count: number }>;
    bufferViews: Array<{ byteOffset?: number }>;
    meshes: Array<{ primitives: Array<{ attributes: Record<string, number> }> }>;
  };
  const a = doc.accessors[doc.meshes[0]!.primitives[0]!.attributes.POSITION!]!;
  const start = 20 + jsonLength + 8 + (doc.bufferViews[a.bufferView]!.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < out.length; i += 1) out[i] = data.readFloatLE(start + i * 4);
  return out;
}

describe('the face settings in the avatar config', () => {
  it('values are kept in -1..1 on the 0.05 grid; zeros, unknown sliders and bad values are dropped', () => {
    assert.equal(cleanFaceValue(0.333), 0.35);
    assert.equal(cleanFaceValue(-7), -1);
    assert.equal(cleanFaceValue(0.01), null);
    assert.equal(cleanFaceValue(Number.NaN), null);
    assert.equal(cleanFaceValue('0.5'), null);
    assert.deepEqual(normalizeFaceValues({ eyeSize: 0.5, noseSize: -2, nonsense: 1, cheeks: 0, jawWidth: Infinity }), { eyeSize: 0.5, noseSize: -1 });
    assert.equal(normalizeFaceValues({ cheeks: 0 }), undefined);
    for (const bad of [null, 3, 'x', [1, 2]]) assert.equal(normalizeFaceValues(bad), undefined);
  });
  it('the face is read, stored and compared with the rest of the avatar, and kept on a change of sex', () => {
    const raw = { schemaVersion: 4, sex: 'male', face: { eyeSize: 0.4, chinLength: -0.25, x: 1 }, eyeColor: 'blue', browColor: 'purple', updatedAt: 'a' };
    const c = normalizeCreatorConfig(raw);
    assert.deepEqual(c.face, { eyeSize: 0.4, chinLength: -0.25 });
    assert.equal(c.eyeColor, 'blue');
    assert.equal(c.browColor, undefined, 'an unknown colour is the painted one');
    const doc = serializeCreatorConfig(c);
    assert.deepEqual(doc.face, { eyeSize: 0.4, chinLength: -0.25 });
    assert.equal(doc.eyeColor, 'blue');
    assert.ok(!('browColor' in doc));
    assert.deepEqual(normalizeCreatorConfig(doc), c);
    assert.ok(!creatorConfigsEqual(c, { ...c, face: { eyeSize: 0.45, chinLength: -0.25 } }));
    assert.ok(!creatorConfigsEqual(c, { ...c, eyeColor: 'green' }));
    assert.ok(creatorConfigsEqual(c, { ...c, face: { chinLength: -0.25, eyeSize: 0.4 }, updatedAt: 'b' }));
    assert.deepEqual(normalizeCreatorConfig({ ...doc, sex: 'female' }).face, c.face);
  });
  it('a lip colour is read, stored and compared like the other colours; an unknown one is the painted lips', () => {
    const c = normalizeCreatorConfig({ schemaVersion: 4, sex: 'male', lipColor: 'berry', updatedAt: 'a' });
    assert.equal(c.lipColor, 'berry');
    assert.equal(serializeCreatorConfig(c).lipColor, 'berry');
    assert.equal(normalizeCreatorConfig({ schemaVersion: 4, sex: 'male', lipColor: 'gold', updatedAt: 'a' }).lipColor, undefined);
    assert.ok(!creatorConfigsEqual(c, { ...c, lipColor: 'red' }));
    assert.ok(!('lipColor' in serializeCreatorConfig(createDefaultCreatorConfig('female'))));
  });
  it('a face saved by an older version (no face) is the face as made; every slider at its end still fits the database check', () => {
    assert.equal(normalizeCreatorConfig({ schemaVersion: 3, sex: 'female', updatedAt: 'a' }).face, undefined);
    const full = { ...createDefaultCreatorConfig('female'), face: Object.fromEntries(FACE_SLIDERS.map((id) => [id, -1])), eyeColor: 'violet' as const, browColor: 'darkBrown' as const, lipColor: 'coral' as const };
    assert.ok(creatorConfigBytes(full) < 1000, `${creatorConfigBytes(full)} bytes`);
  });
  it('each slider is in exactly one group, and the shape sliders are part of them', () => {
    const grouped = FACE_GROUPS.flatMap((g) => g.sliders);
    assert.deepEqual([...grouped].sort(), [...FACE_SLIDERS].sort());
    for (const id of SHAPE_SLIDERS) assert.ok(grouped.includes(id));
  });
  it('the key changes with every slider and colour, and only with them', () => {
    const base = faceLookKey({});
    const keys = new Set([base, ...FACE_SLIDERS.map((id) => faceLookKey({ face: { [id]: 0.5 } })), faceLookKey({ eyeColor: 'blue' }), faceLookKey({ browColor: 'blue' as never }), faceLookKey({ lipColor: 'red' })]);
    assert.equal(keys.size, FACE_SLIDERS.length + 4);
    assert.equal(faceLookKey({ face: {} }), base);
  });
  it('every slider, colour and group has an English and a Turkish text, and they differ', () => {
    const keys = [
      ...FACE_SLIDERS.map((id) => `avatarCreator.face.${id}`),
      ...FACE_GROUPS.map((g) => `avatarCreator.faceGroup.${g.id}`),
      ...EYE_COLOR_IDS.map((id) => `avatarCreator.eyeColor.${id}`),
      ...BROW_COLOR_IDS.map((id) => `avatarCreator.browColor.${id}`),
      ...LIP_COLOR_IDS.map((id) => `avatarCreator.lipColor.${id}`),
      'avatarCreator.ui.lipColor',
    ];
    for (const k of keys) {
      const en = rawMessage('en', k);
      const tr = rawMessage('tr', k);
      assert.ok(en && tr, k);
      assert.notEqual(en, tr, k);
    }
  });
});

describe('the painted features (what the body shader draws)', () => {
  it('the face as made draws nothing new; any change or colour turns the face layer on', () => {
    for (const sex of SEXES) {
      assert.ok(faceIsAsMade(faceShaderParams(sex, {})));
      assert.ok(!faceIsAsMade(faceShaderParams(sex, { face: { browTilt: 0.1 } })));
      assert.ok(!faceIsAsMade(faceShaderParams(sex, { eyeColor: 'green' })));
      assert.ok(!faceIsAsMade(faceShaderParams(sex, { lipColor: 'rose' })), 'a lip colour on the man too (his lips are shaped round the line)');
      assert.ok(faceIsAsMade(faceShaderParams(sex, { face: { cheeks: 1 } })), 'shape sliders are geometry, not paint');
    }
  });
  it('as made, every point of a feature reads its own place (the layers reproduce the painted face)', () => {
    const p = faceShaderParams('female', {});
    for (const f of p.features) {
      const at = featureAt(f.center, f);
      assert.deepEqual(at.source, f.center);
      assert.equal(at.region, 1);
      assert.equal(at.own, 1);
    }
  });
  it('a moved, scaled or turned feature is drawn inside its redrawn region, and its old place is redrawn too', () => {
    for (const sex of SEXES) {
      for (const look of [{ face: { eyeSize: 1, eyeSpacing: 1, eyeHeight: -1, eyeTilt: 1 } }, { face: { browHeight: 1, browThickness: 1, browTilt: -1 } }, { face: { mouthWidth: 1, lipFullness: 1, mouthHeight: -1 } }]) {
        for (const f of faceShaderParams(sex, look).features) {
          // the feature's ellipse at its new place: sample its rim; there the region must be at full strength
          for (let k = 0; k < 32; k += 1) {
            const a = (k / 32) * Math.PI * 2;
            const lx = Math.cos(a) * f.own[0] * f.scale[0];
            const ly = Math.sin(a) * f.own[1] * f.scale[1];
            const c = Math.cos(f.turn);
            const s = Math.sin(f.turn);
            const moved: [number, number] = [f.center[0] + f.shift[0] + c * lx - s * ly, f.center[1] + f.shift[1] + s * lx + c * ly];
            assert.equal(featureAt(moved, f).region, 1, `${sex}: feature cut off by its region`);
            const old: [number, number] = [f.center[0] + Math.cos(a) * f.own[0], f.center[1] + Math.sin(a) * f.own[1]];
            assert.equal(featureAt(old, f).region, 1, `${sex}: old place not redrawn`);
          }
        }
      }
    }
  });
  it('a tilt lifts the outer corners on both sides (mirror image), spacing moves the eyes apart', () => {
    const p = faceShaderParams('male', { face: { eyeTilt: 1, eyeSpacing: 1 } });
    const [right, left] = p.features;
    assert.ok(right!.center[0] < 0 && left!.center[0] > 0);
    assert.equal(right!.turn, -left!.turn);
    assert.ok(left!.turn > 0);
    assert.ok(right!.shift[0] < 0 && left!.shift[0] > 0);
  });
  it('a colour is used as given (sRGB) and "as made" leaves the paint alone', () => {
    const p = faceShaderParams('female', { eyeColor: 'blue', browColor: 'blonde', lipColor: 'red' });
    assert.equal(p.irisTint[3], 1);
    assert.equal(p.browTint[3], 1);
    assert.equal(p.lipTint[3], 1);
    assert.equal(faceShaderParams('female', {}).irisTint[3], 0);
    assert.equal(faceShaderParams('female', {}).lipTint[3], 0);
    for (const sex of SEXES) {
      const lm = FACE_LANDMARKS[sex];
      assert.ok(lm.lipLuminance > 0.2 && lm.lipLuminance <= lm.skinLuminance + 0.01, `${sex}: lips ${lm.lipLuminance}, skin ${lm.skinLuminance}`);
    }
  });
});

describe('the face landmarks and pictures (tools/avatars/face_map.py)', () => {
  it('each face has its pictures, and they are small', () => {
    for (const sex of SEXES) {
      for (const f of [`${sex}_face.jpg`, `${sex}_face_skin.jpg`, `${sex}_face_mask.png`]) {
        assert.ok(existsSync(join(AVATARS, f)), f);
        assert.ok(readFileSync(join(AVATARS, f)).length < 64 * 1024, f);
      }
      const assets = readFileSync(join(ROOT, 'src', 'features', 'avatar', 'creator3d', 'runtime', 'avatarAssets.ts'), 'utf8');
      for (const f of [`${sex}_face.jpg`, `${sex}_face_skin.jpg`, `${sex}_face_mask.png`]) assert.ok(assets.includes(f), `${f} is not required`);
    }
  });
  it('the landmarks are where a face is: eyes above the nose above the mouth above the chin, mirrored, on the head of the 1.9 m model', () => {
    for (const sex of SEXES) {
      const lm = FACE_LANDMARKS[sex];
      const [r, l] = lm.eyes;
      assert.ok(r.x < -0.02 && l.x > 0.02 && Math.abs(r.x + l.x) < 0.004, `${sex}: eyes not mirrored`);
      assert.ok(Math.abs(r.y - l.y) < 0.004);
      assert.ok(lm.brows[0].y > r.y && lm.brows[1].y > l.y);
      assert.ok(lm.head.eyeY > lm.nose.y && lm.nose.y > lm.mouth.y && lm.mouth.y > lm.chin.y && lm.chin.y >= lm.chin.bottomY);
      assert.ok(lm.head.eyeY > 1.65 && lm.head.eyeY < 1.85, `${sex}: eye height ${lm.head.eyeY}`);
      assert.ok(lm.nose.z > lm.head.centerZ && lm.nose.z > lm.mouth.y - 10);
      assert.ok(lm.skinLuminance > lm.irisLuminance && lm.skinLuminance > lm.browLuminance);
    }
  });
});

describe('the face shape (morph targets)', () => {
  for (const sex of SEXES) {
    const pos = bodyPositions(sex);
    const targets = faceShapeTargets(sex, pos);
    it(`${sex}: one target per shape slider, only the face moves, by at most 2 cm`, () => {
      assert.equal(targets.length, SHAPE_SLIDERS.length);
      const lm = FACE_LANDMARKS[sex];
      for (const t of targets) {
        assert.equal(t.length, pos.length);
        let moved = 0;
        for (let i = 0; i < pos.length; i += 3) {
          const d = Math.hypot(t[i]!, t[i + 1]!, t[i + 2]!);
          if (d === 0) continue;
          moved += 1;
          assert.ok(d < 0.02, `${d} m`);
          // only the front of the head between the chin and above the brows
          assert.ok(pos[i + 1]! > lm.chin.bottomY - 0.045 && pos[i + 1]! < lm.brows[0].y + 0.07, `vertex ${i / 3} at y ${pos[i + 1]}`);
          assert.ok(pos[i + 2]! > lm.head.centerZ - 0.025, `vertex ${i / 3} at the back of the head`);
        }
        assert.ok(moved > 10, 'the target moves nothing');
      }
    });
    it(`${sex}: copies of a vertex (UV seams) move together, so the face never tears; left and right are mirror images`, () => {
      const byPlace = new Map<string, string>();
      for (let i = 0; i < pos.length; i += 3) {
        const key = `${pos[i]},${pos[i + 1]},${pos[i + 2]}`;
        const d = targets.map((t) => `${t[i]},${t[i + 1]},${t[i + 2]}`).join('|');
        const seen = byPlace.get(key);
        if (seen !== undefined) assert.equal(seen, d, 'two copies of one vertex move apart');
        else byPlace.set(key, d);
      }
      // mirror: a vertex at +x moves like its mirror at -x, with x flipped (checked on the targets' own formula)
      const probe = new Float32Array([0.05, FACE_LANDMARKS[sex].mouth.y - 0.02, FACE_LANDMARKS[sex].head.centerZ + 0.07, -0.05, FACE_LANDMARKS[sex].mouth.y - 0.02, FACE_LANDMARKS[sex].head.centerZ + 0.07]);
      for (const t of faceShapeTargets(sex, probe)) {
        assert.ok(Math.abs(t[0]! + t[3]!) < 1e-7 && Math.abs(t[1]! - t[4]!) < 1e-7 && Math.abs(t[2]! - t[5]!) < 1e-7);
      }
    });
  }
  it('the influences are the slider values in the target order', () => {
    assert.deepEqual(faceShapeInfluences({ face: { cheeks: 0.5, faceWidth: -1 } }), SHAPE_SLIDERS.map((id) => (id === 'cheeks' ? 0.5 : id === 'faceWidth' ? -1 : 0)));
  });
});
