import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { rawMessage } from '../../../../core/i18n/translate.ts';
import { beardHair } from '../engine/beard.ts';
import { creatorConfigBytes, createDefaultCreatorConfig, creatorConfigsEqual, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import { changeBody, outfitOf } from '../engine/creatorPanels.ts';
import {
  BEARD_IDS,
  BLUSH_COLORS,
  EXTRAS,
  EXTRA_KEYS,
  EXTRA_STYLES,
  FRAME_COLORS,
  GLASSES_IDS,
  LENS_COLORS,
  LINER_COLORS,
  MUSTACHE_IDS,
  SHADOW_COLORS,
  coveredParts,
  extraFits,
  extraPicture,
  seenExtras,
} from '../engine/extras.ts';
import { landmarksFor } from '../engine/faceModels.ts';
import { facePaint } from '../engine/facePaint.ts';
import { buildGlasses } from '../engine/glasses.ts';
import { FACE_IDS, SEXES, type AvatarCreatorConfig, type FaceId, type Sex } from '../engine/types.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..', '..');
const LANGUAGES = ['en', 'tr', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th'] as const;

/** Everything a body can wear on its face, the last of each list. */
const full = (sex: Sex): AvatarCreatorConfig => ({ ...createDefaultCreatorConfig(sex, 'a'), ...Object.fromEntries(EXTRA_KEYS.filter((k) => extraFits(k, sex)).map((k) => [k, EXTRAS[k].at(-1)])) });

interface Head {
  sex: Sex;
  faceId?: FaceId;
  position: Float32Array;
  normal: Float32Array;
  index: ArrayLike<number>;
}
async function head(sex: Sex, faceId?: FaceId): Promise<Head> {
  const b = readFileSync(join(ROOT, 'assets', 'avatars', 'heads', `${faceId ?? sex}.glb`));
  const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) mesh = n as THREE.Mesh;
  });
  const g = (mesh as unknown as THREE.Mesh).geometry;
  const flat = (name: string) => {
    const a = g.getAttribute(name);
    return Float32Array.from({ length: a.count * 3 }, (_, i) => a.getComponent(Math.floor(i / 3), i % 3));
  };
  return { sex, faceId, position: flat('position'), normal: flat('normal'), index: g.index!.array };
}
const heads = await Promise.all(SEXES.flatMap((sex) => [undefined, ...FACE_IDS.filter((f) => f.startsWith(`${sex}_`))].map((f) => head(sex, f))));

describe('what is worn on a face: the document', () => {
  it('keeps every choice, small enough for the database, and drops what is unknown', () => {
    for (const sex of SEXES) {
      const c = full(sex);
      assert.deepEqual(normalizeCreatorConfig(serializeCreatorConfig(c)), c);
      assert.ok(creatorConfigBytes(c) < 700);
      for (const key of EXTRA_KEYS) {
        assert.equal(normalizeCreatorConfig({ ...c, [key]: 'nothing like it' })[key], undefined, key);
        assert.equal(normalizeCreatorConfig({ ...c, [key]: 3 })[key], undefined, key);
        if (extraFits(key, sex)) assert.ok(!creatorConfigsEqual(c, { ...c, [key]: undefined }), `${key} is a change of avatar`);
      }
    }
  });
  it('beards belong to the man and make-up to the woman; glasses and marks to both', () => {
    assert.equal(normalizeCreatorConfig({ sex: 'female', beard: 'full', mustache: 'thick' }).beard, undefined);
    assert.equal(normalizeCreatorConfig({ sex: 'male', liner: 'cat', blush: 'sun' }).liner, undefined);
    for (const sex of SEXES) assert.deepEqual(normalizeCreatorConfig({ sex, glasses: 'round', freckles: 'nose', mole: 'lip', scar: 'brow' }).glasses, 'round');
  });
  it('a change of body keeps glasses and marks, and gives the beard back on the way back', () => {
    const man = { ...createDefaultCreatorConfig('male', 'a'), beard: 'full', beardColor: 'red', glasses: 'aviator', scar: 'brow' } as const;
    const wardrobe = { male: outfitOf(man) };
    const woman = changeBody(man, 'female', wardrobe, 'x');
    assert.deepEqual([woman.beard, woman.beardColor, woman.glasses, woman.scar], [undefined, undefined, 'aviator', 'brow']);
    const back = changeBody({ ...woman, glasses: 'round', liner: 'cat' }, 'male', wardrobe, 'x');
    assert.deepEqual([back.beard, back.beardColor, back.glasses, back.liner], ['full', 'red', 'round', undefined]);
  });
  it('a mask or a visor takes the place of what is under it, the choice stays', () => {
    const look = { beard: 'full', mustache: 'thick', glasses: 'round', scar: 'nose' } as const;
    assert.deepEqual(seenExtras(look, ['male_top_ninja']), { scar: 'nose' });
    assert.deepEqual(seenExtras(look, ['male_top_varsity_jacket', undefined]), look);
    assert.deepEqual(coveredParts(['male_hair_knight_helmet']), ['glasses']);
    assert.deepEqual(coveredParts(['male_hair_viking_helmet', 'male_hair_king_crown']), []);
  });
});

describe('what is worn on a face: pictures and names', () => {
  it('every style has a picture on its card for each body (tools/avatars/pictures/make.mjs)', () => {
    const files = new Set(readdirSync(join(ROOT, 'assets', 'avatars', 'pictures')));
    for (const sex of SEXES) for (const key of EXTRA_STYLES.filter((k) => extraFits(k, sex))) for (const id of EXTRAS[key]) assert.ok(files.has(`${extraPicture(sex, key, id)}.webp`), extraPicture(sex, key, id));
  });
  it('every style and colour has a name in every language', () => {
    for (const lang of LANGUAGES) {
      for (const key of EXTRA_STYLES) for (const id of EXTRAS[key]) assert.equal(typeof rawMessage(lang, `avatarCreator.extra.${key}.${id}`), 'string', `${lang} ${key}.${id}`);
      for (const key of EXTRA_STYLES.filter((k) => k !== 'glasses')) assert.equal(typeof rawMessage(lang, `avatarCreator.extraKind.${key}`), 'string', `${lang} ${key}`);
      for (const tab of ['beard', 'makeup', 'glasses', 'marks']) assert.equal(typeof rawMessage(lang, `avatarCreator.faceGroup.${tab}`), 'string', `${lang} ${tab}`);
      for (const table of [LINER_COLORS, SHADOW_COLORS, BLUSH_COLORS, FRAME_COLORS, LENS_COLORS]) for (const id of Object.keys(table)) assert.equal(typeof rawMessage(lang, `avatarCreator.tint.${id}`), 'string', `${lang} ${id}`);
    }
  });
});

describe('the beard grows out of every face of the man', () => {
  const men = heads.filter((h) => h.sex === 'male');
  for (const h of men) {
    it(h.faceId ?? 'male', () => {
      const lm = landmarksFor('male', h.faceId);
      for (const [beard, mustache] of [...BEARD_IDS.map((b) => [b, undefined] as const), ...MUSTACHE_IDS.map((m) => [undefined, m] as const), ['long', 'walrus'] as const]) {
        const name = `${beard} ${mustache}`;
        const hair = beardHair(h.position, h.normal, h.index, lm, beard, mustache);
        if (beard === 'stubble') {
          assert.ok(!hair || hair.index.length === 0, 'stubble is painted');
          continue;
        }
        assert.ok(hair && hair.index.length > 100, name);
        const n = hair.position.length / 3;
        assert.ok(n < 65536 && hair.index.length / 3 < 16000, `${name}: ${hair.index.length / 3} triangles`);
        assert.ok(hair.position.every(Number.isFinite) && hair.normal.every(Number.isFinite), name);
        assert.ok(hair.index.every((i) => i < n) && hair.root.every((i) => i < h.position.length / 3), name);
        let [left, right] = [0, 0];
        for (let i = 0; i < n; i += 1) {
          const [x, y] = [hair.position[i * 3]!, hair.position[i * 3 + 1]!];
          assert.ok(y < lm.head.eyeY + 0.03, `${name}: over the eyes`);
          assert.ok(y > lm.head.eyeY - 0.27, `${name}: on the chest`);
          if (x < 0) left += 1;
          else right += 1;
        }
        assert.ok(Math.abs(left - right) < n * 0.12, `${name}: lopsided ${left} ${right}`);
      }
    });
  }
});

describe('the glasses sit on every face', () => {
  for (const h of heads) {
    it(h.faceId ?? h.sex, () => {
      const lm = landmarksFor(h.sex, h.faceId);
      for (const id of GLASSES_IDS) {
        const g = buildGlasses(id, 'black', h.position, h.index, lm);
        for (const part of [g.frame, g.lens]) {
          const n = part.position.length / 3;
          assert.ok(n > 0 && Array.from(part.position).every(Number.isFinite) && Array.from(part.index).every((i) => i < n), id);
        }
        assert.ok(g.frame.index.length / 3 < 9000, `${id}: ${g.frame.index.length / 3} triangles`);
        // no point of the glass lies in the skin: seen from the front nothing of the face within 1.5 cm of it stands before it
        for (let i = 0; i < g.lens.position.length; i += 9) {
          const [x, y, z] = [g.lens.position[i]!, g.lens.position[i + 1]!, g.lens.position[i + 2]!];
          for (let v = 0; v < h.position.length; v += 3) {
            if (Math.abs(h.position[v]! - x) > 0.002 || Math.abs(h.position[v + 1]! - y) > 0.002) continue;
            assert.ok(h.position[v + 2]! < z + 0.0005, `${id}: the face comes through the glass at ${x.toFixed(3)} ${y.toFixed(3)}`);
          }
        }
      }
    });
  }
});

describe('make-up and marks', () => {
  it('are numbers the picture can use, on every face and for every style, and nothing without a choice', () => {
    for (const h of heads) {
      const lm = landmarksFor(h.sex, h.faceId);
      const bare = facePaint({}, lm);
      const fine = (o: unknown): boolean => (typeof o === 'number' ? Number.isFinite(o) : typeof o !== 'object' || o === null || Object.values(o).every(fine));
      for (const key of EXTRA_STYLES.filter((k) => !['beard', 'mustache', 'glasses'].includes(k))) {
        for (const id of EXTRAS[key]) {
          const p = facePaint({ [key]: id }, lm);
          assert.ok(fine(p), `${key} ${id}`);
          assert.notDeepEqual(p, bare, `${key} ${id} shows nothing`);
        }
      }
    }
  });
});
