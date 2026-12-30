/**
 * The round picture of an avatar (pure): which pictures of `assets/avatars/portraits/` lie over each other (made by `tools/avatars/pictures/portraits.mjs`, one camera for
 * all). The face model, skin tone, top, hair and hair colour are the person's own; the fine face settings (eye colour, shape) are not in it.
 */
import type { Portrait } from '../../../../core/faces';
import { wornHairColor } from './clothes.ts';
import { HAIR_COLORS } from './hairColor.ts';
import type { AvatarCreatorConfig } from './types.ts';

export function portraitOf(config: Pick<AvatarCreatorConfig, 'sex' | 'faceId' | 'skinTone' | 'top' | 'hair' | 'hairColor'>): Portrait {
  const layers: { file: string; tint?: string }[] = [{ file: `face_${config.faceId ?? config.sex}_${config.skinTone ?? 'painted'}` }];
  if (config.top) layers.push({ file: config.top });
  if (config.hair) {
    const color = wornHairColor(config);
    if (color) {
      const [root, tip] = HAIR_COLORS[color];
      layers.push({ file: `${config.hair}_whole`, tint: root }, { file: `${config.hair}_light`, tint: tip }, { file: `${config.hair}_shade` });
    } else layers.push({ file: config.hair });
  }
  return layers;
}
