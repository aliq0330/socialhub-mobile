/**
 * Types of the avatar creator (pure TypeScript, no Three.js, no React Native: runs under `node --test`).
 *
 * The app has exactly two avatars: a man and a woman (Meshy models the owner supplied on 2026-12-16, `assets/avatars/`,
 * `tools/avatars/build_avatars.py`). What a person chooses is small JSON: which of the two, which animation their avatar plays
 * on their profile page, the face (eyes, brows, mouth, the face's shape and the eye and brow colours: `face.ts`) and, for the
 * clothes worn on each slot (top, bottom, shoes, hair: `assets/avatars/clothes/`, made with `tools/avatars/fit_garment.py` or the
 * garment studio `tools/garment-studio/`) and the wings (`assets/avatars/wings/`, `tools/avatars/build_wings.py`). Body and height stay as made.
 */
import type { BrowColorId, EyeColorId, FaceValues, LipColorId } from './face.ts';

export type Sex = 'male' | 'female';
export const SEXES: readonly Sex[] = ['male', 'female'];

/** Version 6: adds the wings. Version 5: adds the bottom, shoes and hair slots. Version 4: adds the face. Version 3: adds the worn top. Version 2: the two Meshy avatars. Version 1 (the old MakeHuman creator and the stylized bodies) is read as "this sex". */
export const CREATOR_SCHEMA_VERSION = 6;

/** The clips in `assets/avatars/clips.glb` (names as they are in the file; shown to people through `avatarCreator.clip.<id>`). */
export const AVATAR_CLIPS = [
  'Idle_11',
  'Idle_12',
  'Walking', // i18n-ignore: clip name inside the GLB file
  'Running', // i18n-ignore: clip name inside the GLB file
  'Big_Heart_Gesture',
  'Cheer_with_Both_Hands_1',
  'Scheming_Hand_Rub',
  'Stand_Clap_and_Sit_Down',
  'Step_Right_for_Exercise',
  'mage_soell_cast_4',
  'Walk_Backward_with_Grenade_inplace',
  'Sit_and_Drink',
  'Fall1', // i18n-ignore: clip name inside the GLB file
] as const;
export type AvatarClipId = (typeof AVATAR_CLIPS)[number];

/** The garments in `assets/avatars/clothes/` (data: shown to people through `avatarCreator.cloth.<id>`). */
export const CLOTH_IDS = ['female_top_beige_knit', 'male_sweater_taupe_knit', 'female_top_navy_puffer_coat'] as const;
export type ClothId = (typeof CLOTH_IDS)[number];

/** Where a garment is worn. One garment per slot; the order is the order they are drawn and listed in. */
export const CLOTH_SLOTS = ['top', 'bottom', 'shoes', 'hair'] as const;
export type ClothSlot = (typeof CLOTH_SLOTS)[number];

/**
 * The wings in `assets/avatars/wings/` (data: shown to people through `avatarCreator.wing.<id>`). Unlike a garment they belong to no
 * body: they hang on the upper-back bone of either avatar and flutter with the clip that plays (`engine/wings.ts`).
 */
export const WING_IDS = ['celestial'] as const;
export type WingId = (typeof WING_IDS)[number];

export interface AvatarCreatorConfig {
  schemaVersion: number;
  sex: Sex;
  /** The clip played on the profile page; absent = the idle clip. */
  animation?: AvatarClipId;
  /** The garment worn on each slot; absent = none. Only a garment made for this sex and that slot is kept (`normalizeCreatorConfig`). */
  top?: ClothId;
  bottom?: ClothId;
  shoes?: ClothId;
  hair?: ClothId;
  /** The wings on the back; absent = none. They fit both bodies, so a change of body keeps them. */
  wings?: WingId;
  /** Face sliders (-1..1, 0 = as made; zeros are not stored). Absent = the face as made. */
  face?: FaceValues;
  /** Absent = the painted colour. */
  eyeColor?: EyeColorId;
  browColor?: BrowColorId;
  lipColor?: LipColorId;
  updatedAt: string;
}
