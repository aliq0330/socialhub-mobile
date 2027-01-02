/**
 * The round picture of an avatar (pure): which pictures of `assets/avatars/portraits/` lie over each other (made by `tools/avatars/pictures/portraits.mjs`, one camera for
 * all). The face model, skin tone, top, hair, hair colour, beard and glasses are the person's own; make-up, marks and the fine
 * face settings (eye colour, shape) are not in it: they are smaller than a dot there.
 */
import type { Portrait } from '../../../../core/faces';
import { overHair, wornHairColor } from './clothes.ts';
import { FRAME_COLORS, LENS_COLORS, beardColorOf, glassesColorsOf, seenExtras, type FaceExtras } from './extras.ts';
import { HAIR_COLORS } from './hairColor.ts';
import type { AvatarCreatorConfig } from './types.ts';

export function portraitOf(config: Pick<AvatarCreatorConfig, 'sex' | 'faceId' | 'skinTone' | 'top' | 'hair' | 'hairColor'> & FaceExtras): Portrait {
  const face = config.faceId ?? config.sex;
  const seen = seenExtras(config, [config.top, config.hair]);
  const layers: { file: string; tint?: string }[] = [{ file: `face_${face}_${config.skinTone ?? 'painted'}` }];
  if (config.top) layers.push({ file: config.top });
  const beards = [seen.beard && `beard_${seen.beard}`, seen.mustache && `mustache_${seen.mustache}`].filter(Boolean);
  if (beards.length) {
    const tint = HAIR_COLORS[beardColorOf(seen, config.hair ? (wornHairColor(config) ?? undefined) : undefined)][0];
    for (const b of beards) layers.push({ file: `${b}_${face}`, tint });
  }
  const colors = glassesColorsOf(seen);
  if (colors) {
    // clear glass is not seen at this size
    if (colors.lens !== 'clear') layers.push({ file: `lens_${seen.glasses}_${face}`, tint: LENS_COLORS[colors.lens].hex });
    layers.push({ file: `glasses_${seen.glasses}_${face}`, tint: FRAME_COLORS[colors.frame].hex });
  }
  if (config.hair) {
    const color = wornHairColor(config);
    if (color) {
      const [root, tip] = HAIR_COLORS[color];
      layers.push({ file: `${config.hair}_whole`, tint: root }, { file: `${config.hair}_light`, tint: tip }, { file: `${config.hair}_shade` });
      // the crown or the hat over that hair keeps its own colours
      if (overHair(config.hair)) layers.push({ file: config.hair });
    } else layers.push({ file: config.hair });
  }
  return layers;
}
