import type { ClothId, Sex, WingId } from '../engine/types';

/** The bundled files of the two avatars (`assets/avatars/`, built by `tools/avatars/build_avatars.py`). */
export interface AvatarFiles {
  body: number;
  base: number;
  normal: number;
  mr: number;
  /** The face seen from the front, its bare skin and its masks (`tools/avatars/face_map.py`), for the face settings. */
  face: number;
  faceSkin: number;
  faceMask: number;
}

export const AVATAR_FILES: Readonly<Record<Sex, AvatarFiles>> = {
  male: {
    body: require('../../../../../assets/avatars/male.glb'),
    base: require('../../../../../assets/avatars/male_base.jpg'),
    normal: require('../../../../../assets/avatars/male_normal.jpg'),
    mr: require('../../../../../assets/avatars/male_mr.jpg'),
    face: require('../../../../../assets/avatars/male_face.jpg'),
    faceSkin: require('../../../../../assets/avatars/male_face_skin.jpg'),
    faceMask: require('../../../../../assets/avatars/male_face_mask.png'),
  },
  female: {
    body: require('../../../../../assets/avatars/female.glb'),
    base: require('../../../../../assets/avatars/female_base.jpg'),
    normal: require('../../../../../assets/avatars/female_normal.jpg'),
    mr: require('../../../../../assets/avatars/female_mr.jpg'),
    face: require('../../../../../assets/avatars/female_face.jpg'),
    faceSkin: require('../../../../../assets/avatars/female_face_skin.jpg'),
    faceMask: require('../../../../../assets/avatars/female_face_mask.png'),
  },
};

/** The skeleton and every clip (both avatars use it). */
export const CLIPS_FILE: number = require('../../../../../assets/avatars/clips.glb');

/** The files of one garment: the skinned mesh and its knit pictures (they repeat over the garment's UVs). */
export interface ClothFiles {
  mesh: number;
  base: number;
  normal: number;
}

/** The bundled garments (`assets/avatars/clothes/`, built by `tools/avatars/fit_garment.py`). */
export const CLOTH_FILES: Readonly<Record<ClothId, ClothFiles>> = {
  female_top_beige_knit: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_beige_knit.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_beige_knit_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_beige_knit_normal.jpg'),
  },
  male_sweater_taupe_knit: {
    mesh: require('../../../../../assets/avatars/clothes/male_sweater_taupe_knit.glb'),
    base: require('../../../../../assets/avatars/clothes/male_sweater_taupe_knit_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_sweater_taupe_knit_normal.jpg'),
  },
  female_top_navy_puffer_coat: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_navy_puffer_coat.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_navy_puffer_coat_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_navy_puffer_coat_normal.jpg'),
  },
};

/** The files of one pair of wings: the skinned mesh with its own small rig and its three pictures. */
export interface WingFiles {
  mesh: number;
  base: number;
  normal: number;
  mr: number;
}

/** The bundled wings (`assets/avatars/wings/`, built by `tools/avatars/build_wings.py`). */
export const WING_FILES: Readonly<Record<WingId, WingFiles>> = {
  celestial: {
    mesh: require('../../../../../assets/avatars/wings/celestial.glb'),
    base: require('../../../../../assets/avatars/wings/celestial_base.jpg'),
    normal: require('../../../../../assets/avatars/wings/celestial_normal.jpg'),
    mr: require('../../../../../assets/avatars/wings/celestial_mr.jpg'),
  },
};
