// The people in the stands (Kafa Topu, Yakan Top, Basket Atışı), step 1: the app's own two avatars in eight looks and three poses, as pictures.
// node tools/games/crowd/draw.mjs <work folder>     then     python3 tools/games/crowd/build.py <work folder>     and     node tools/packs.mjs
import { createDefaultCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config.ts';
import { drawPictures } from '../../avatars/pictures/draw.mjs';

const out = process.argv[2];
if (!out) throw new Error('work folder?');
/** All in white or grey tops: the game dyes them in the colours of its two sides. */
export const LOOKS = [
  ['female', { top: 'female_top_white_tee', bottom: 'female_bottom_blue_skinny_jeans', hair: 'female_hair_long_brown', skinTone: 'peach' }],
  ['male', { top: 'male_top_white_tee', bottom: 'male_bottom_blue_jeans', hair: 'male_hair_quiff', skinTone: 'honey' }],
  ['female', { top: 'female_top_cream_hoodie', bottom: 'female_bottom_black_cargo', hair: 'female_hair_ponytail', skinTone: 'caramel' }],
  ['male', { top: 'male_top_cream_hoodie', bottom: 'male_bottom_khaki_cargo', hair: 'male_hair_afro', skinTone: 'caramel' }],
  ['female', { top: 'female_top_grey_tee', bottom: 'female_bottom_denim_shorts', hair: 'female_hair_blonde_bob', skinTone: 'fair' }],
  ['male', { top: 'male_top_grey_tee', bottom: 'male_bottom_navy_shorts', hair: 'male_hair_curtains', skinTone: 'peach' }],
  ['female', { top: 'female_top_white_fitted_crop', bottom: 'female_bottom_khaki_cargo', hair: 'female_hair_curly_ponytail', skinTone: 'honey' }],
  ['male', { top: 'male_top_grey_hoodie', bottom: 'male_bottom_washed_jeans', hair: 'male_hair_messy_curls', skinTone: 'fair' }],
];
const POSES = [['Relaxed', 0.6], ['Clap', 0.9], ['Celebrate', 1.5]];
const jobs = LOOKS.flatMap(([sex, wear], i) => POSES.flatMap(([clip, at], k) => {
  const p = { config: { ...createDefaultCreatorConfig(sex), shoes: `${sex}_shoes_white_sneakers`, ...wear }, clip, at: at + (i % 4) * 0.04, turn: 0, pitch: 0, width: 384, height: 768, span: [2.2, -0.02] };
  return [{ ...p, name: `${i}_${k}` }, { ...p, name: `${i}_${k}_top`, layer: 'garment', only: wear.top }];
}));
process.exitCode = (await drawPictures(jobs, out)) ? 1 : 0;
