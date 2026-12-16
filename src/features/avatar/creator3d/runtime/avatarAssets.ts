import type { ClothId, Sex } from '../engine/types';

/** The bundled files of the two avatars (`assets/avatars/`, built by `tools/avatars/build_avatars.py`). */
export interface AvatarFiles {
  body: number;
  base: number;
  normal: number;
  mr: number;
}

export const AVATAR_FILES: Readonly<Record<Sex, AvatarFiles>> = {
  male: {
    body: require('../../../../../assets/avatars/male.glb'),
    base: require('../../../../../assets/avatars/male_base.jpg'),
    normal: require('../../../../../assets/avatars/male_normal.jpg'),
    mr: require('../../../../../assets/avatars/male_mr.jpg'),
  },
  female: {
    body: require('../../../../../assets/avatars/female.glb'),
    base: require('../../../../../assets/avatars/female_base.jpg'),
    normal: require('../../../../../assets/avatars/female_normal.jpg'),
    mr: require('../../../../../assets/avatars/female_mr.jpg'),
  },
};

/** The skeleton and every clip (both avatars use it). */
export const CLIPS_FILE: number = require('../../../../../assets/avatars/clips.glb');

/** The bundled garments (`assets/avatars/clothes/`, built by `tools/avatars/fit_garment.py`). */
export const CLOTH_FILES: Readonly<Record<ClothId, number>> = {
  female_top_beige_knit: require('../../../../../assets/avatars/clothes/female_top_beige_knit.glb'),
};
