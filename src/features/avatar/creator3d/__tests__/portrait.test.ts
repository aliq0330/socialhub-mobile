import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { CLOTHES } from '../engine/clothes.ts';
import { createDefaultCreatorConfig } from '../engine/config.ts';
import { portraitOf } from '../engine/portrait.ts';
import { SKIN_TONE_IDS } from '../engine/skin.ts';
import { FACE_IDS, SEXES } from '../engine/types.ts';

const files = new Set(readdirSync('assets/avatars/portraits'));
const missing = (config: Parameters<typeof portraitOf>[0]) => portraitOf(config).filter((l) => !files.has(`${l.file}.webp`)).map((l) => l.file);

describe('round portraits', () => {
  it('has a picture of every face in every skin tone', () => {
    for (const sex of SEXES) {
      for (const faceId of [undefined, ...FACE_IDS.filter((f) => f.startsWith(`${sex}_`))]) {
        for (const skinTone of [undefined, ...SKIN_TONE_IDS]) assert.deepEqual(missing({ sex, faceId, skinTone }), []);
      }
    }
  });
  it('has a picture of every top and every hairstyle (after a new one: node tools/avatars/pictures/portraits.mjs, then node tools/packs.mjs)', () => {
    for (const c of CLOTHES.filter((x) => x.slot === 'top' || x.slot === 'hair')) {
      const { sex } = createDefaultCreatorConfig(c.sex);
      assert.deepEqual(missing({ sex, [c.slot]: c.id }), [], c.id);
    }
  });
  it('tints hair in the colour of the person and never a helmet', () => {
    const hair = CLOTHES.find((c) => c.slot === 'hair' && c.hairColor)!;
    const helmet = CLOTHES.find((c) => c.slot === 'hair' && !c.hairColor)!;
    const a = portraitOf({ sex: hair.sex, hair: hair.id, hairColor: 'black' });
    const b = portraitOf({ sex: hair.sex, hair: hair.id, hairColor: 'blonde' });
    assert.notEqual(a[1]!.tint, b[1]!.tint);
    assert.ok(portraitOf({ sex: helmet.sex, hair: helmet.id, hairColor: 'black' }).every((l) => l.tint === undefined));
  });
});
