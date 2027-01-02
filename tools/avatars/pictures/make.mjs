// Draws the pictures of the creator screen into assets/avatars/pictures/: tops, bottoms and the wings on their own, hair on a face, shoes on feet, every costume on
// its body, both busts, every face and every animation. Run it after a garment, a face, a clip or a body is added or changed (needs Playwright with Chromium):
// node tools/avatars/pictures/make.mjs            all pictures, and the list src/features/avatar/creator3d/pictures.ts
// node tools/avatars/pictures/make.mjs male_hair  only the pictures whose name matches, and the list
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { CLOTHES } from '../../../src/features/avatar/creator3d/engine/clothes.ts';
import { createDefaultCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config.ts';
import { COSTUMES, COSTUME_BEARDS } from '../../../src/features/avatar/creator3d/engine/costumes.ts';
import { EXTRAS, EXTRA_STYLES, extraFits, extraPicture } from '../../../src/features/avatar/creator3d/engine/extras.ts';
import { AVATAR_CLIPS, FACE_IDS, SEXES, WING_IDS } from '../../../src/features/avatar/creator3d/engine/types.ts';
import { drawPictures } from './draw.mjs';

const here = import.meta.dirname;
const root = path.join(here, '..', '..', '..');
const out = path.join(root, 'assets', 'avatars', 'pictures');
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;

/** What the avatar wears in the busts and the animations. */
const DRESSED = {
  female: { top: 'female_top_varsity_jacket', bottom: 'female_bottom_baggy_jeans', shoes: 'female_shoes_chunky_sneakers', hair: 'female_hair_long_layers', eyeColor: 'brown' },
  male: { top: 'male_top_varsity_jacket', bottom: 'male_bottom_baggy_jeans', shoes: 'male_shoes_chunky_sneakers', hair: 'male_hair_layered' },
};
const HEIGHT = { female: 1.66, male: 1.78 };
/** Top and bottom of a face's picture, metres. */
const FACE_SPAN = { female: [1.618, 1.32], male: [1.73, 1.42] };
/** The moment of each clip that shows it best, and the side it is seen from. */
const POSE = {
  Idle: [1, 24],
  Relaxed: [5, 24],
  Hands_on_hips: [1.2, 24],
  Walk: [0.42, 40],
  Run: [0.25, 46],
  Sit: [1, -50],
  Sit_clap: [1.6, -40],
  Sit_laugh: [4.2, -50],
  Wave: [0.1, 14],
  Clap: [0, 30],
  Salute: [1.2, 24],
  Bow: [0.8, 50],
  Kiss: [1.7, 24],
  Laugh: [2.5, 40],
  Cry: [2, 20],
  Celebrate: [3.4, 14],
  Victory: [1, 14],
  Excited: [1.7, 24],
  Think: [2, 20],
  Yawn: [5.4, 14],
  Macarena: [1.1, 30],
  Twist: [2.2, 24],
  Ymca: [0.4, 8],
  Salsa: [0.6, 14],
  Rumba: [0.4, 20],
  Samba: [5, 20],
  Belly_dance: [2.6, 14],
  Hip_hop: [3.2, 20],
  Robot: [2.1, 14],
  Shuffle: [1.8, 30],
  K_pop: [6, 14],
  Chicken: [1, 14],
  Yes: [0.6, 24],
  Kneel: [1, 40],
  Sign: [2.4, 34],
  Throw: [0.95, 24],
  Slow_dance: [1, 34],
  Slow_follow: [1, 34],
};
/** How each kind of garment is photographed. */
const GARMENT_VIEW = { top: [-18, 0.05], bottom: [-18, 0.05], shoes: [-42, 0.24], hair: [-28, 0.05] };

/** How far a costume's headwear rises over the head, metres (absent: a cap or a crown). */
const TALL = { male_black_knight: 0.27, male_wizard: 0.23, male_viking: 0.12, female_viking: 0.12, female_witch: 0.22 };

const base = (sex) => ({ ...createDefaultCreatorConfig(sex), ...DRESSED[sex] });
const jobs = [];
for (const c of CLOTHES) {
  const [turn, pitch] = GARMENT_VIEW[c.slot];
  const job = { name: c.id, clip: 'Idle', at: 0.05, turn, pitch, height: 420 };
  const h = HEIGHT[c.sex];
  // hair is shown on a face and shoes on feet, as large as the card (the owner, 2026-12-27); tops and bottoms on their own
  if (c.slot === 'hair') jobs.push({ ...job, config: { ...createDefaultCreatorConfig(c.sex), top: `${c.sex}_top_white_tee`, ...(c.sex === 'female' ? { eyeColor: 'brown' } : null), hair: c.id }, width: 580, close: { garment: c.id, top: h + 0.03, bottom: h - 0.3, floor: h - 0.5 } });
  else if (c.slot === 'shoes') jobs.push({ ...job, config: { ...createDefaultCreatorConfig(c.sex), shoes: c.id }, width: 580, close: { garment: c.id, top: 0.27, bottom: -0.13, floor: -0.13 }, shadow: true });
  else jobs.push({ ...job, config: { ...createDefaultCreatorConfig(c.sex), [c.slot]: c.id }, width: 480, box: [370, 372] });
}
// a costume is worn on the card: from the top of its headwear to the hips
for (const c of COSTUMES) {
  const top = HEIGHT[c.sex] + (TALL[c.id] ?? 0.07);
  jobs.push({ name: `costume_${c.id}`, config: { ...createDefaultCreatorConfig(c.sex), ...c.wear, ...COSTUME_BEARDS[c.id] }, clip: 'Idle', at: 0.05, turn: c.sex === 'female' ? -20 : 20, pitch: 0.05, width: 480, height: 352, span: [top, HEIGHT[c.sex] * 0.52] });
}
for (const id of WING_IDS) jobs.push({ name: `wings_${id}`, config: { ...base('female'), wings: id }, clip: 'Idle', at: 0.05, turn: 180, pitch: 0.05, width: 440, height: 520, span: wingSpan() });
for (const sex of SEXES) {
  const h = HEIGHT[sex];
  jobs.push({ name: `bust_${sex}`, config: base(sex), clip: 'Idle', at: 0.05, turn: sex === 'female' ? -14 : 14, pitch: 0.05, width: 480, height: 480, span: [h + 0.06, h - 0.44] });
  // the face the body was made with, and the other face models of that body
  for (const faceId of [undefined, ...FACE_IDS.filter((id) => id.startsWith(`${sex}_`))]) {
    jobs.push({ name: `face_${faceId ?? sex}`, config: { ...createDefaultCreatorConfig(sex), ...(faceId ? { faceId } : null) }, clip: 'Idle', at: 0.05, turn: 0, pitch: -0.05, width: 312, height: 360, span: FACE_SPAN[sex], aside: 0.012 });
  }
  for (const clip of AVATAR_CLIPS) {
    if (!POSE[clip]) throw new Error(`no moment chosen for the clip ${clip}: add it to POSE`);
    const [at, turn] = POSE[clip];
    jobs.push({ name: `pose_${sex}_${clip}`, config: base(sex), clip, at, turn, pitch: 0.05, width: 300, height: 420, span: [h * 1.14, -0.04], shadow: true });
  }
}
// what is worn on a face (beards, make-up, freckles, glasses): [top, bottom] of the picture in metres, the turn, and how far the picture's middle lies beside the face's
const EXTRA_VIEW = {
  male: {
    beard: [1.665, 1.475, 26, 0],
    mustache: [1.637, 1.533, 14, 0],
    glasses: [1.702, 1.56, 16, 0.002],
    freckles: [1.645, 1.555, 10, 0],
    mole: { lip: [1.615, 1.535, 14, 0.005], cheek: [1.625, 1.545, -14, -0.018], eye: [1.67, 1.59, 14, 0.015], chin: [1.59, 1.51, 14, 0], nose: [1.645, 1.565, -14, 0.022] },
    scar: { brow: [1.7, 1.6, -14, -0.02], cheek: [1.655, 1.555, 26, 0.03], cross: [1.645, 1.545, -26, -0.025], lip: [1.615, 1.525, 14, 0.005], nose: [1.67, 1.57, 0, 0] },
  },
  female: {
    liner: [1.545, 1.478, 24, 0.014],
    eyeshadow: [1.55, 1.483, 24, 0.014],
    blush: [1.545, 1.425, 20, 0],
    glasses: [1.58, 1.45, 16, -0.018],
    freckles: [1.525, 1.435, 10, -0.005],
    mole: { lip: [1.5, 1.42, 14, -0.005], cheek: [1.51, 1.43, -14, -0.018], eye: [1.545, 1.465, 14, 0.015], chin: [1.49, 1.41, 14, -0.01], nose: [1.525, 1.445, -14, 0] },
    scar: { brow: [1.57, 1.47, -14, -0.02], cheek: [1.53, 1.43, 26, 0.02], cross: [1.525, 1.425, -26, -0.025], lip: [1.5, 1.42, 14, -0.005], nose: [1.54, 1.44, 0, 0] },
  },
};
for (const sex of SEXES) {
  for (const key of EXTRA_STYLES.filter((k) => extraFits(k, sex))) {
    for (const id of EXTRAS[key]) {
      const view = EXTRA_VIEW[sex][key];
      const [top, bottom, turn, beside] = Array.isArray(view) ? view : view[id];
      jobs.push({ name: extraPicture(sex, key, id), config: { ...createDefaultCreatorConfig(sex), ...(sex === 'female' ? { eyeColor: 'brown' } : null), [key]: id }, clip: 'Idle', at: 0.05, turn, pitch: 0, width: 312, height: 210, span: [top, bottom], aside: -beside });
    }
  }
}
/** The wings' card is a cut of the creator's own head-to-hips shot from behind: head at 158/844, hips at 520/844 of the picture. */
function wingSpan() {
  const h = HEIGHT.female;
  const perPx = (h * 0.5) / (520 - 158);
  const top = h + 158 * perPx;
  return [top, top - 844 * perPx];
}

const failed = await drawPictures(jobs.filter((j) => !only || only.test(j.name)), out);

// ---- the list of the pictures that are ordinary files (Metro needs a literal require for each)
const line = (key, name) => `  ${key}: require('../../../../assets/avatars/pictures/${name}.webp'),`;
writeFileSync(
  path.join(root, 'src', 'features', 'avatar', 'creator3d', 'pictures.ts'),
  `// Written by tools/avatars/pictures/make.mjs: do not edit by hand.
import type { AvatarClipId, FaceId, Sex, WingId } from './engine/types.ts';

/**
 * The pictures on the creator's cards (\`assets/avatars/pictures/\`), drawn from the avatars' own 3D files. Those of the garments and hairstyles travel in one pack
 * (\`components/ClothPicture.tsx\`, \`tools/packs.mjs\`). Here the costumes, by their id.
 */
export const COSTUME_PICTURES: Readonly<Record<string, number>> = {
${COSTUMES.map((c) => line(c.id, `costume_${c.id}`)).join('\n')}
};

export const WING_PICTURES: Readonly<Record<WingId, number>> = {
${WING_IDS.map((id) => line(id, `wings_${id}`)).join('\n')}
};

export const BUST_PICTURES: Readonly<Record<Sex, number>> = {
${SEXES.map((s) => line(s, `bust_${s}`)).join('\n')}
};

/** The face models, and under the body's name the face it was made with. */
export const FACE_PICTURES: Readonly<Record<Sex | FaceId, number>> = {
${[...SEXES, ...FACE_IDS].map((id) => line(id, `face_${id}`)).join('\n')}
};

export const POSE_PICTURES: Readonly<Record<Sex, Readonly<Record<AvatarClipId, number>>>> = {
${SEXES.map((s) => `  ${s}: {\n${AVATAR_CLIPS.map((c) => `  ${line(c, `pose_${s}_${c}`)}`).join('\n')}\n  },`).join('\n')}
};
`,
);
const files = readdirSync(out);
const missing = jobs.filter((j) => !files.includes(`${j.name}.webp`)).map((j) => j.name);
const extra = files.filter((f) => !jobs.some((j) => `${j.name}.webp` === f));
console.log(`${files.length} pictures, ${Math.round(files.reduce((n, f) => n + statSync(path.join(out, f)).size, 0) / 1024)} KB`);
if (missing.length) console.log('missing:', missing.join(', '));
if (extra.length) console.log('no longer used (delete them):', extra.join(', '));
process.exitCode = failed || missing.length ? 1 : 0;
