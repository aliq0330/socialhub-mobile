import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { createDefaultCreatorConfig, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import { changeBody, outfitOf } from '../engine/creatorPanels.ts';
import { FACE_SLIDERS, MOUTH_SLIDERS, faceIsAsMade, faceShaderParams, faceShapeTargets, featureAt, mouthShapeTargets } from '../engine/face.ts';
import { FACE_LANDMARKS } from '../engine/faceLandmarks.ts';
import { faceSexOf, facesFor, isFaceFor, landmarksFor } from '../engine/faceModels.ts';
import { FACE_IDS, SEXES, type Sex } from '../engine/types.ts';
import { decodeBase64, maskBodyIndexAll, readBodyMask } from '../runtime/bodyMask.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const AVATARS = join(ROOT, 'assets', 'avatars');
const FACES = join(AVATARS, 'faces');

interface Gltf {
  accessors: Array<{ bufferView: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string }>;
  bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
  meshes: Array<{ primitives: Array<{ attributes: Record<string, number>; indices: number }>; extras?: unknown }>;
  nodes: Array<{ name: string }>;
  skins: Array<{ joints: number[]; inverseBindMatrices: number }>;
  images?: unknown[];
  animations?: unknown[];
}

function open(file: string) {
  const data = readFileSync(file);
  const length = data.readUInt32LE(12);
  const doc = JSON.parse(data.toString('utf8', 20, 20 + length)) as Gltf;
  const read = (index: number): { values: Float64Array; components: number } => {
    const a = doc.accessors[index]!;
    const view = doc.bufferViews[a.bufferView]!;
    const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type]!;
    const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]!;
    const stride = view.byteStride ?? size * components;
    const start = 20 + length + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const at = (o: number) => {
      switch (a.componentType) {
        case 5126:
          return data.readFloatLE(o);
        case 5125:
          return data.readUInt32LE(o);
        case 5123:
          return data.readUInt16LE(o) / (a.normalized ? 65535 : 1);
        case 5122:
          return data.readInt16LE(o) / (a.normalized ? 32767 : 1);
        default:
          return data.readUInt8(o) / (a.normalized ? 255 : 1);
      }
    };
    const values = new Float64Array(a.count * components);
    for (let i = 0; i < a.count; i += 1) for (let c = 0; c < components; c += 1) values[i * components + c] = at(start + i * stride + c * size);
    return { values, components };
  };
  const primitive = doc.meshes[0]!.primitives[0]!;
  return { doc, attribute: (name: string) => read(primitive.attributes[name]!).values, index: read(primitive.indices).values, inverse: read(doc.skins[0]!.inverseBindMatrices).values };
}

const bodies = Object.fromEntries(SEXES.map((sex) => [sex, open(join(AVATARS, `${sex}.glb`))])) as Record<Sex, ReturnType<typeof open>>;
const placeOf = (p: Float64Array, v: number) => `${p[v * 3]!.toFixed(6)},${p[v * 3 + 1]!.toFixed(6)},${p[v * 3 + 2]!.toFixed(6)}`;

/** The edges (as pairs of places) that belong to one triangle only. */
function borderOf(p: Float64Array, index: ArrayLike<number>): Set<string> {
  const seen = new Map<string, number>();
  for (let t = 0; t < index.length; t += 3) {
    for (let i = 0; i < 3; i += 1) {
      const e = [placeOf(p, index[t + i]!), placeOf(p, index[t + ((i + 1) % 3)]!)].sort().join('|');
      seen.set(e, (seen.get(e) ?? 0) + 1);
    }
  }
  return new Set([...seen].filter(([, n]) => n === 1).map(([e]) => e));
}

describe('the face model in the avatar config', () => {
  it('each body has four face models besides the one it was made with', () => {
    for (const sex of SEXES) assert.equal(facesFor(sex).length, 4, sex);
    for (const id of FACE_IDS) assert.ok(id.startsWith(`${faceSexOf(id)}_`), id);
  });
  it('is read, stored and compared; a face of the other body, an unknown one or junk is the face as made', () => {
    for (const id of FACE_IDS) {
      const sex = faceSexOf(id);
      const c = normalizeCreatorConfig({ schemaVersion: 7, sex, faceId: id, updatedAt: 'a' });
      assert.equal(c.faceId, id);
      assert.deepEqual(normalizeCreatorConfig(serializeCreatorConfig(c)), c);
      assert.ok(!creatorConfigsEqual(c, createDefaultCreatorConfig(sex, 'a')));
      assert.equal(normalizeCreatorConfig({ sex: sex === 'male' ? 'female' : 'male', faceId: id }).faceId, undefined);
    }
    for (const bad of ['male_nobody', 3, null, {}, '']) assert.equal(normalizeCreatorConfig({ sex: 'male', faceId: bad }).faceId, undefined);
    assert.ok(!isFaceFor('male_soft', 'female'));
    assert.ok(!('faceId' in serializeCreatorConfig(createDefaultCreatorConfig('male'))));
  });
  it('an avatar saved before (version 6) keeps everything and has the face it was made with', () => {
    const c = normalizeCreatorConfig({ schemaVersion: 6, sex: 'female', hair: 'female_hair_ponytail', wings: 'celestial', face: { eyeSize: 0.4 }, eyeColor: 'blue', updatedAt: 'a' });
    assert.deepEqual(c, { schemaVersion: 7, sex: 'female', hair: 'female_hair_ponytail', wings: 'celestial', face: { eyeSize: 0.4 }, eyeColor: 'blue', updatedAt: 'a' });
  });
  it('a face model stays with its body: it goes at a change of body and comes back with it, while the sliders, the colours and the wings stay on', () => {
    const c = normalizeCreatorConfig({ sex: 'male', faceId: 'male_sharp', hair: 'male_hair_quiff', wings: 'celestial', face: { cheeks: 0.5 }, lipColor: 'rose', updatedAt: 'a' });
    const woman = changeBody(c, 'female', { male: outfitOf(c), female: {} });
    assert.deepEqual(woman, normalizeCreatorConfig({ sex: 'female', wings: 'celestial', face: { cheeks: 0.5 }, lipColor: 'rose', updatedAt: 'a' }));
    assert.ok(creatorConfigsEqual(changeBody({ ...woman, faceId: 'female_round' }, 'male', { male: outfitOf(c) }), c));
    assert.equal(changeBody(c, 'female', { female: { faceId: 'male_soft' } }).faceId, undefined);
  });
  it('every face has an English and a Turkish name', () => {
    for (const id of ['original', ...FACE_IDS]) for (const l of ['en', 'tr'] as const) assert.ok(rawMessage(l, `avatarCreator.faceModel.${id}`), `${l} ${id}`);
    for (const l of ['en', 'tr'] as const) assert.ok(rawMessage(l, 'avatarCreator.faceGroup.model'));
  });
});

describe('the face model files (assets/avatars/faces)', () => {
  const assets = readFileSync(join(ROOT, 'src/features/avatar/creator3d/runtime/avatarAssets.ts'), 'utf8');
  it('are exactly the files the app requires, and small', () => {
    const files = readdirSync(FACES).sort();
    const required = [...assets.matchAll(/require\('[^']*\/avatars\/faces\/([^']+)'/g)].map((m) => m[1]!).sort();
    assert.deepEqual(files, required);
    for (const id of FACE_IDS) for (const end of ['.glb', '_face.jpg', '_mask.png']) assert.ok(existsSync(join(FACES, id + end)), id + end);
    for (const f of files) assert.ok(readFileSync(join(FACES, f)).length < (f.endsWith('.glb') ? 260 : 64) * 1024, f);
  });
  for (const id of FACE_IDS) {
    const sex = faceSexOf(id);
    const file = open(join(FACES, `${id}.glb`));
    const body = bodies[sex];
    const pos = file.attribute('POSITION');
    const bodyPos = body.attribute('POSITION');
    const mask = readBodyMask(file.doc.meshes[0]!.extras);
    it(`${id}: one skinned mesh on the body's own joints, with valid weights and no pictures inside`, () => {
      const { doc } = file;
      assert.equal(doc.meshes.length, 1);
      assert.ok(!doc.images?.length && !doc.animations?.length);
      assert.deepEqual(doc.skins[0]!.joints.map((j) => doc.nodes[j]!.name), body.doc.skins[0]!.joints.map((j) => body.doc.nodes[j]!.name));
      assert.deepEqual([...file.inverse], [...body.inverse]);
      const w = file.attribute('WEIGHTS_0');
      const j = file.attribute('JOINTS_0');
      for (let i = 0; i < w.length; i += 4) assert.ok(Math.abs(w[i]! + w[i + 1]! + w[i + 2]! + w[i + 3]! - 1) < 1e-4);
      assert.ok(Math.max(...j) < 52);
      for (const n of file.attribute('NORMAL')) assert.ok(Number.isFinite(n));
      assert.ok(file.index.length / 3 < 8000, `${file.index.length / 3} triangles`);
    });
    it(`${id}: hides body triangles of the front of the head only, and closes the hole they leave edge by edge`, () => {
      assert.ok(mask);
      const index = Uint32Array.from(body.index);
      assert.equal(mask.count, index.length / 3);
      const bits = decodeBase64(mask.mask);
      const hidden: number[] = [];
      for (let t = 0; t < mask.count; t += 1) if ((bits[t >> 3]! >> (t & 7)) & 1) hidden.push(index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!);
      assert.ok(hidden.length > 900);
      assert.equal(maskBodyIndexAll(index, [mask])!.length, index.length - hidden.length);
      for (const v of hidden) assert.ok(bodyPos[v * 3 + 1]! > 1.55, 'a triangle below the head is hidden');
      assert.deepEqual([...borderOf(pos, file.index)].sort(), [...borderOf(bodyPos, hidden)].sort());
    });
    it(`${id}: with every shape slider the border moves with the body, so the head never opens`, () => {
      const lm = landmarksFor(sex, id);
      const border = new Set([...borderOf(pos, file.index)].flatMap((e) => e.split('|')));
      const shift = (p: Float64Array) => {
        const targets = faceShapeTargets(sex, p, lm);
        const out = new Map<string, number[]>();
        for (let v = 0; v < p.length / 3; v += 1) if (border.has(placeOf(p, v))) out.set(placeOf(p, v), targets.flatMap((t) => [t[v * 3]!, t[v * 3 + 1]!, t[v * 3 + 2]!]));
        return out;
      };
      const mine = shift(pos);
      const theirs = shift(bodyPos);
      assert.equal(mine.size, border.size);
      for (const [place, d] of mine) d.forEach((v, i) => assert.ok(Math.abs(v - theirs.get(place)![i]!) < 1e-6, place));
    });
    it(`${id}: the mouth sliders move the lips as geometry (paint and relief together), never the border, and never fold the surface`, () => {
      const lm = landmarksFor(sex, id);
      const border = new Set([...borderOf(pos, file.index)].flatMap((e) => e.split('|')));
      const targets = mouthShapeTargets(pos, lm);
      assert.equal(targets.length, MOUTH_SLIDERS.length);
      for (const t of targets) {
        let most = 0;
        for (let v = 0; v < pos.length / 3; v += 1) {
          const d = Math.hypot(t[v * 3]!, t[v * 3 + 1]!, t[v * 3 + 2]!);
          most = Math.max(most, d);
          if (border.has(placeOf(pos, v))) assert.equal(d, 0, 'the border moves');
        }
        assert.ok(most > 0.002 && most < 0.012, `${most} m`);
      }
      // seen from the front no part of the lips turns over, with all three sliders at an end
      for (const [a, b, c] of [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]] as const) {
        const at = (v: number, axis: number) => pos[v * 3 + axis]! + a * targets[0]![v * 3 + axis]! + b * targets[1]![v * 3 + axis]! + c * targets[2]![v * 3 + axis]!;
        const area = (get: (v: number, axis: number) => number, t: number) => {
          const [p, q, r] = [file.index[t]!, file.index[t + 1]!, file.index[t + 2]!];
          return (get(q, 0) - get(p, 0)) * (get(r, 1) - get(p, 1)) - (get(r, 0) - get(p, 0)) * (get(q, 1) - get(p, 1));
        };
        for (let t = 0; t < file.index.length; t += 3) {
          const before = area((v, axis) => pos[v * 3 + axis]!, t);
          if (before > 1e-7) assert.ok(area(at, t) > 0, `a triangle folds over (${a}, ${b}, ${c})`);
        }
      }
      assert.ok(faceIsAsMade(faceShaderParams(sex, { face: { mouthWidth: 1, lipFullness: -1, mouthHeight: 1 } }, lm)), 'the paint is moved a second time');
      assert.deepEqual(mouthShapeTargets(bodyPos, FACE_LANDMARKS[sex]), [], 'the original faces keep the painted sliders');
    });
    it(`${id}: its landmarks lie where a face is, and every painted part stays inside its own region`, () => {
      const lm = landmarksFor(sex, id);
      const own = FACE_LANDMARKS[sex];
      assert.deepEqual([lm.view, lm.frontZ, lm.head, lm.chin.bottomY], [own.view, own.frontZ, own.head, own.chin.bottomY]);
      const [r, l] = lm.eyes;
      assert.ok(r.x < -0.02 && l.x > 0.02 && Math.abs(r.x + l.x) < 0.006, 'eyes not mirrored');
      assert.ok(lm.brows[0].y > r.y && lm.brows[1].y > l.y && r.y > lm.nose.y && lm.nose.y > lm.mouth.y && lm.mouth.y > lm.chin.y);
      assert.ok(lm.skinLuminance > lm.irisLuminance && lm.skinLuminance > lm.browLuminance && lm.lipLuminance < lm.skinLuminance);
      for (const slider of FACE_SLIDERS) {
        for (const value of [-1, 1]) {
          for (const f of faceShaderParams(sex, { face: { [slider]: value } }, lm).features) {
            for (let k = 0; k < 16; k += 1) {
              const a = (k / 16) * Math.PI * 2;
              assert.equal(featureAt([f.center[0] + Math.cos(a) * f.own[0], f.center[1] + Math.sin(a) * f.own[1]], f).region, 1, `${slider}: old place not redrawn`);
            }
          }
        }
      }
    });
  }
});
