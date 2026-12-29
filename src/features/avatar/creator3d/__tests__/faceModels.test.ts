import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { lidHeight } from '../engine/blink.ts';
import { createDefaultCreatorConfig, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import { changeBody, outfitOf } from '../engine/creatorPanels.ts';
import { EYE_SLIDERS, FACE_SLIDERS, MOUTH_SLIDERS, SHAPE_SLIDERS, faceDeform, faceTargets, type FaceValues } from '../engine/face.ts';
import { FACE_LANDMARKS } from '../engine/faceLandmarks.ts';
import { faceSexOf, facesFor, isFaceFor, landmarksFor } from '../engine/faceModels.ts';
import { FACE_IDS, SEXES, type Sex } from '../engine/types.ts';
import { decodeBase64, encodeBase64, maskBodyIndexAll, readBodyMask, readTriangleSource } from '../runtime/bodyMask.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const AVATARS = join(ROOT, 'assets', 'avatars');
/** The ten heads: the two the avatars were made with and the face models. */
const HEADS = [...SEXES, ...FACE_IDS] as const;
const sexOf = (id: (typeof HEADS)[number]): Sex => (id === 'male' || id === 'female' ? id : faceSexOf(id));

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
const shown = Object.fromEntries(SEXES.map((sex) => [sex, open(join(AVATARS, 'bodies', `${sex}.glb`))])) as Record<Sex, ReturnType<typeof open>>;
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
    const woman = changeBody(c, 'female', { male: outfitOf(c), female: {} }, 'u');
    assert.deepEqual(woman, normalizeCreatorConfig({ sex: 'female', wings: 'celestial', face: { cheeks: 0.5 }, lipColor: 'rose', updatedAt: 'a' }));
    assert.ok(creatorConfigsEqual(changeBody({ ...woman, faceId: 'female_round' }, 'male', { male: outfitOf(c) }, 'u'), c));
    assert.equal(changeBody(c, 'female', { female: { faceId: 'male_soft' } }, 'u').faceId, undefined);
  });
  it('every face has an English and a Turkish name', () => {
    for (const id of ['original', ...FACE_IDS]) for (const l of ['en', 'tr'] as const) assert.ok(rawMessage(l, `avatarCreator.faceModel.${id}`), `${l} ${id}`);
    for (const l of ['en', 'tr'] as const) assert.ok(rawMessage(l, 'avatarCreator.faceGroup.model'));
  });
});

/** The open edges at the neck between two heights, by direction (16 of them) round the axis of the neck. */
function neckEdges(p: Float64Array, index: ArrayLike<number>, from: number, to: number): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const e of borderOf(p, index)) {
    const [x, y, z] = e.split('|')[0]!.split(',').map(Number) as [number, number, number];
    if (y < from || y > to) continue;
    const k = (Math.round(Math.atan2(x, z + 0.03) / (Math.PI / 8)) + 16) % 16;
    out.set(k, [...(out.get(k) ?? []), y]);
  }
  return out;
}

describe('the heads and the bodies the app draws (tools/avatars/heads)', () => {
  const assets = readFileSync(join(ROOT, 'src/features/avatar/creator3d/runtime/avatarAssets.ts'), 'utf8');
  it('are exactly the files the app requires, and small', () => {
    const limits: Record<string, number> = { heads: 450, bodies: 850, faces: 80 }; // bodies: 750 before the hands were built anew on 2026-12-29
    for (const [folder, limit] of Object.entries(limits)) {
      const files = readdirSync(join(AVATARS, folder)).sort();
      const required = [...assets.matchAll(new RegExp(`require\\('[^']*/avatars/${folder}/([^']+)'`, 'g'))].map((m) => m[1]!).sort();
      assert.deepEqual(files, required, folder);
      for (const f of files) assert.ok(readFileSync(join(AVATARS, folder, f)).length < limit * 1024, f);
    }
    assert.deepEqual(readdirSync(join(AVATARS, 'heads')).sort(), HEADS.map((id) => `${id}.glb`).sort());
    assert.deepEqual(readdirSync(join(AVATARS, 'faces')).sort(), HEADS.flatMap((id) => [`${id}_face.jpg`, `${id}_mask.png`]).sort());
  });
  const checkSkin = (file: ReturnType<typeof open>, body: ReturnType<typeof open>) => {
    const { doc } = file;
    assert.equal(doc.meshes.length, 1);
    assert.ok(!doc.images?.length && !doc.animations?.length);
    assert.deepEqual(doc.skins[0]!.joints.map((j) => doc.nodes[j]!.name), body.doc.skins[0]!.joints.map((j) => body.doc.nodes[j]!.name));
    assert.deepEqual([...file.inverse], [...body.inverse]);
    const w = file.attribute('WEIGHTS_0');
    for (let i = 0; i < w.length; i += 4) assert.ok(Math.abs(w[i]! + w[i + 1]! + w[i + 2]! + w[i + 3]! - 1) < 1e-3);
    assert.ok(Math.max(...file.attribute('JOINTS_0')) < 52);
  };
  for (const sex of SEXES) {
    it(`${sex}: the body ends at the neck and its triangles know which triangle of the body of the garments they are`, () => {
      const file = shown[sex];
      checkSkin(file, bodies[sex]);
      const source = readTriangleSource(file.doc.meshes[0]!.extras)!;
      const index = Uint32Array.from(file.index);
      assert.equal(source.count, bodies[sex].index.length / 3);
      assert.equal(source.of.length, index.length / 3);
      assert.ok(Math.max(...source.of) < source.count);
      const p = file.attribute('POSITION');
      const lm = FACE_LANDMARKS[sex];
      // the collar rises behind the neck: nothing of the old face or skull is left
      for (const v of index) assert.ok(p[v * 3 + 1]! < (p[v * 3 + 2]! > lm.head.centerZ ? lm.mouth.y : lm.nose.y), 'a piece of the old head');
      // a garment hides the refined triangles of the body triangle it names: the triangle lies where that one was
      const old = bodies[sex];
      const q = old.attribute('POSITION');
      for (let t = 0; t < source.of.length; t += 97) {
        const mid = [0, 1, 2].map((a) => (p[index[t * 3]! * 3 + a]! + p[index[t * 3 + 1]! * 3 + a]! + p[index[t * 3 + 2]! * 3 + a]!) / 3);
        const s = source.of[t]! * 3;
        const near = Math.min(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((a) => q[old.index[s + k]! * 3 + a]! - mid[a]!))));
        assert.ok(near < 0.09, `triangle ${t}: ${near} m from its source`);
      }
      const bits = new Uint8Array(Math.ceil(source.count / 8));
      bits[source.of[0]! >> 3]! |= 1 << (source.of[0]! & 7);
      const kept = maskBodyIndexAll(index, [{ count: source.count, mask: encodeBase64(bits) }], source)!;
      assert.equal(kept.length, index.length - 3 * [...source.of].filter((t) => t === source.of[0]).length);
    });
  }
  for (const id of HEADS) {
    const sex = sexOf(id);
    const file = open(join(AVATARS, 'heads', `${id}.glb`));
    const pos = file.attribute('POSITION');
    const lm = landmarksFor(sex, id === sex ? undefined : (id as (typeof FACE_IDS)[number]));
    it(`${id}: one skinned mesh on the body's own joints, with soft shade, light enough for a phone`, () => {
      checkSkin(file, bodies[sex]);
      assert.ok(file.index.length / 3 < 16000, `${file.index.length / 3} triangles`);
      const attributes = file.doc.meshes[0]!.primitives[0]!.attributes;
      assert.ok('COLOR_0' in attributes);
      // the eye closes in the shader, along the lids: a head that pulls its skin down smears the painted lashes over the eye
      assert.ok(!('_BLINK' in attributes));
    });
    it(`${id}: the lids of both eyes lie round the iris, meet in the corners and keep clear of the brows`, () => {
      for (const [k, eye] of lm.eyes.entries()) {
        const { lid } = eye;
        assert.ok(lid.x[0] < lid.x[1] && Math.abs(lid.x[1] - lid.x[0] - 0.038) < 0.005, 'the width of an eye');
        for (const [n, x] of lid.x.entries()) {
          for (const which of ['upper', 'lower'] as const) assert.ok(Math.abs(lidHeight(lid, x, which) - lid.y[n]!) < 1e-6, 'a corner is open');
        }
        for (let n = 1; n < 40; n += 1) {
          const x = lid.x[0] + ((lid.x[1] - lid.x[0]) * n) / 40;
          assert.ok(lidHeight(lid, x, 'upper') > lidHeight(lid, x, 'lower'), `the lids cross at ${x}`);
        }
        const [up, low] = [lidHeight(lid, eye.irisX, 'upper'), lidHeight(lid, eye.irisX, 'lower')];
        assert.ok(low < eye.irisY && eye.irisY < up, 'the middle of the iris is not between the lids');
        // on the eye's edge, not in the skin over it or across the iris: the opening is as high as the iris it shows
        assert.ok(up - low > eye.iris * 0.95 && up - low < eye.iris * 2.3, `${(up - low) * 1000} mm open, iris ${eye.iris * 1000}`);
        assert.ok(lid.lashes > 0.0015 && lid.lashes < 0.0085 && up + lid.lashes < lm.brows[k]!.y, 'the lashes reach the brow');
      }
    });
    it(`${id}: the neck goes down inside the body's collar on every side, so no gap can show`, () => {
      const collar = neckEdges(shown[sex].attribute('POSITION'), shown[sex].index, 1.55, 1.8);
      const neck = neckEdges(pos, file.index, 1.4, 1.75);
      let compared = 0;
      for (const [k, ys] of collar) {
        const under = neck.get(k);
        if (!under) continue; // a long straight edge without a vertex in this direction
        compared += 1;
        assert.ok(Math.max(...under) < Math.min(...ys) - 0.015, `direction ${k}: the head ends at ${Math.max(...under)}, the body at ${Math.min(...ys)}`);
      }
      assert.ok(compared >= 13, `${compared} directions`);
    });
    it(`${id}: a chin stands out over the throat (the join of neck and body had drawn it flat into a double chin, tools/avatars/body/shoulders.py)`, () => {
      // the skin under the chin on the middle of the face: how far forward it lies, height by height
      const front = (y0: number, y1: number): number => {
        let z = -1;
        for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]!) < 0.012 && pos[i + 1]! > y0 && pos[i + 1]! < y1) z = Math.max(z, pos[i + 2]!);
        return z;
      };
      const low = sex === 'male' ? 1.642 : 1.637;
      const chin = front(low + 0.004, low + 0.012);
      const throat = front(low - 0.032, low - 0.012);
      assert.ok(chin - throat > 0.04, `the chin stands ${((chin - throat) * 1000).toFixed(0)} mm in front of the throat`);
      // straight down from the lip, not sloping back to the throat
      assert.ok(front(low + 0.024, low + 0.044) - chin < (sex === 'male' ? 0.016 : 0.023), 'the chin runs away');
    });
    it(`${id}: a bald head is whole under every top (the groom's suit hid the ears and the temples with it)`, () => {
      const { of } = readTriangleSource(file.doc.meshes[0]!.extras)!;
      const jaw = sex === 'male' ? 1.66 : 1.645; // collars may hide the neck below it
      const dir = join(AVATARS, 'clothes');
      const tops = readdirSync(dir).filter((f) => f.startsWith(`${sex}_top_`) && f.endsWith('.glb') && f !== `${sex}_top_ninja.glb`); // the ninja's suit has a hood of its own
      assert.ok(tops.length > 10);
      for (const top of tops) {
        const mask = readBodyMask(open(join(dir, top)).doc.meshes[0]!.extras);
        if (!mask) continue;
        const bits = decodeBase64(mask.mask);
        let gone = 0;
        of.forEach((s, t) => {
          if (!((bits[s >> 3]! >> (s & 7)) & 1)) return;
          if ([0, 1, 2].every((c) => pos[file.index[t * 3 + c]! * 3 + 1]! > jaw)) gone += 1;
        });
        assert.equal(gone, 0, `${top} hides ${gone} triangles of the head`);
      }
    });
    it(`${id}: the sliders never move the neck, and never turn the face inside out, alone or all together`, () => {
      const targets = faceTargets(sex, pos, lm);
      const shift = (face: FaceValues) => {
        const k = faceDeform({ face });
        const out = Float64Array.from(pos);
        targets.forEach((t, n) => {
          if (k[n]) for (let i = 0; i < out.length; i += 1) out[i]! += t[i]! * k[n]!;
        });
        return out;
      };
      const normal = (p: Float64Array, t: number): [number, number, number] => {
        const [a, b, c] = [file.index[t]! * 3, file.index[t + 1]! * 3, file.index[t + 2]! * 3];
        const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
        const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
        return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      };
      targets.forEach((t, n) => {
        let most = 0;
        for (let v = 0; v < pos.length / 3; v += 1) {
          const d = Math.hypot(t[v * 3]!, t[v * 3 + 1]!, t[v * 3 + 2]!);
          most = Math.max(most, d);
          if (pos[v * 3 + 1]! < lm.chin.bottomY - 0.045) assert.equal(d, 0, 'the neck moves');
        }
        assert.ok(most > 0.001 && most < 0.02, `target ${n}: ${most} m`);
      });
      const faces: FaceValues[] = [];
      for (const v of [-1, 1]) {
        for (const id_ of [...SHAPE_SLIDERS, ...MOUTH_SLIDERS, ...EYE_SLIDERS]) faces.push({ [id_]: v });
        faces.push(Object.fromEntries(FACE_SLIDERS.map((s) => [s, v])));
        faces.push(Object.fromEntries(FACE_SLIDERS.map((s, i) => [s, i % 2 ? v : -v])));
      }
      const made: Array<[number, [number, number, number]]> = [];
      for (let t = 0; t < file.index.length; t += 3) {
        const n = normal(pos, t);
        if (Math.hypot(...n) > 2e-7) made.push([t, n]);
      }
      for (const face of faces) {
        const p = shift(face);
        let turned = 0;
        for (const [t, n] of made) {
          const m = normal(p, t);
          if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] <= 0) turned += 1;
        }
        // single slivers in the corner of an eye or a lip may turn with every slider at its end; a fold is dozens of them
        assert.ok(turned <= (Object.keys(face).length > 1 ? 8 : 2), `${JSON.stringify(face)}: ${turned} triangles turned over`);
      }
    });
    it(`${id}: its landmarks lie where a face is`, () => {
      const own = FACE_LANDMARKS[sex];
      assert.deepEqual([lm.view, lm.head.jointY], [own.view, own.head.jointY]);
      const [r, l] = lm.eyes;
      assert.ok(r.x < -0.02 && l.x > 0.02 && Math.abs(r.x + l.x) < 0.006, 'eyes not mirrored');
      for (const e of lm.eyes) assert.ok(Math.hypot(e.irisX - e.x, e.irisY - e.y) < e.halfWidth * 0.5 && e.iris < e.halfWidth, 'the iris is not in the eye');
      assert.ok(lm.brows[0].y > r.y && lm.brows[1].y > l.y && r.y > lm.nose.y && lm.nose.y > lm.mouth.y && lm.mouth.y > lm.chin.y);
      assert.ok(lm.skinLuminance > lm.irisLuminance && lm.skinLuminance > lm.browLuminance && lm.lipLuminance < lm.skinLuminance);
    });
  }
});

describe('hands stay whole', () => {
  for (const sex of SEXES) it(`${sex}: no garment takes a piece of a finger (the long skirts took a third of them)`, () => {
    const file = shown[sex];
    const { of } = readTriangleSource(file.doc.meshes[0]!.extras)!;
    const place = file.attribute('POSITION');
    const reach = Math.max(...Array.from({ length: place.length / 3 }, (_, v) => place[v * 3]!)); // the arms lie out to the sides
    const dir = join(AVATARS, 'clothes');
    for (const name of readdirSync(dir).filter((f) => f.startsWith(`${sex}_`) && f.endsWith('.glb') && !f.includes('_top_ninja'))) { // the ninja wears gloves
      const mask = readBodyMask(open(join(dir, name)).doc.meshes[0]!.extras);
      if (!mask) continue;
      const bits = decodeBase64(mask.mask);
      let gone = 0;
      of.forEach((s, t) => {
        if ((bits[s >> 3]! >> (s & 7)) & 1 && [0, 1, 2].every((c) => Math.abs(place[file.index[t * 3 + c]! * 3]!) > reach - 0.085)) gone += 1;
      });
      assert.ok(gone < 3, `${name} hides ${gone} triangles of the fingers`);
    }
  });
});
