// Draws the layers of the round portraits into assets/avatars/portraits/: every face in every skin tone with every beard and every pair of glasses, every top and every hairstyle, all seen by one camera, so that the
// phone lays them over each other (`src/shared/components/Portrait.tsx`) and everybody has the face, the hair and the top of their own avatar in every list. Run it after a
// face, a top, a hairstyle or a body is added or changed (needs Playwright with Chromium), then `node tools/packs.mjs`:
// node tools/avatars/pictures/portraits.mjs             all layers
// node tools/avatars/pictures/portraits.mjs male_hair   only the layers whose name matches
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

import { CLOTHES } from '../../../src/features/avatar/creator3d/engine/clothes.ts';
import { createDefaultCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config.ts';
import { BEARD_IDS, GLASSES_IDS, MUSTACHE_IDS } from '../../../src/features/avatar/creator3d/engine/extras.ts';
import { SKIN_TONE_IDS } from '../../../src/features/avatar/creator3d/engine/skin.ts';
import { FACE_IDS, SEXES } from '../../../src/features/avatar/creator3d/engine/types.ts';
import { drawPictures } from './draw.mjs';

const out = path.join(import.meta.dirname, '..', '..', '..', 'assets', 'avatars', 'portraits');
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
/** Top and bottom of the picture, metres: over the hair, down to the collar. */
const SPAN = { female: [1.745, 1.335], male: [1.865, 1.435] };

const jobs = [];
const add = (name, sex, wear, layer) => jobs.push({ name, config: { ...createDefaultCreatorConfig(sex), ...wear }, layer, clip: 'Idle', at: 0.05, turn: sex === 'female' ? -14 : 14, pitch: 0, width: 192, height: 192, span: SPAN[sex] });
for (const sex of SEXES) {
  for (const faceId of [undefined, ...FACE_IDS.filter((id) => id.startsWith(`${sex}_`))]) {
    for (const skinTone of [undefined, ...SKIN_TONE_IDS]) add(`face_${faceId ?? sex}_${skinTone ?? 'painted'}`, sex, { faceId, skinTone }, 'body');
    const face = faceId ?? sex;
    if (sex === 'male') {
      for (const beard of BEARD_IDS) add(`beard_${beard}_${face}`, sex, { faceId, beard, beardColor: 'black' }, 'beard');
      for (const mustache of MUSTACHE_IDS) add(`mustache_${mustache}_${face}`, sex, { faceId, mustache, beardColor: 'black' }, 'beard');
    }
    for (const glasses of GLASSES_IDS) {
      add(`glasses_${glasses}_${face}`, sex, { faceId, glasses }, 'frame');
      add(`lens_${glasses}_${face}`, sex, { faceId, glasses, lensColor: 'smoke' }, 'lens');
    }
  }
}
for (const c of CLOTHES) {
  if (c.slot === 'top') add(c.id, c.sex, { top: c.id }, 'garment');
  if (c.slot === 'hair' && !c.hairColor) add(c.id, c.sex, { hair: c.id }, 'garment');
  if (c.slot === 'hair' && (c.hairColor || c.underHair)) for (const shape of ['whole', 'light', 'shade']) add(`${c.id}_${shape}`, c.sex, { hair: c.id, hairColor: 'black' }, shape);
}

const failed = await drawPictures(jobs.filter((j) => !only || only.test(j.name)), out);
const files = readdirSync(out);
const missing = jobs.filter((j) => !files.includes(`${j.name}.webp`)).map((j) => j.name);
const extra = files.filter((f) => !jobs.some((j) => `${j.name}.webp` === f));
console.log(`${files.length} layers, ${Math.round(files.reduce((n, f) => n + statSync(path.join(out, f)).size, 0) / 1024)} KB`);
if (missing.length) console.log('missing:', missing.join(', '));
if (extra.length) console.log('no longer used (delete them):', extra.join(', '));
process.exitCode = failed || missing.length ? 1 : 0;
