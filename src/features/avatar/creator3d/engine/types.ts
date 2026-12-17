/**
 * Types of the avatar creator (pure TypeScript, no Three.js, no React Native: runs under `node --test`).
 *
 * The app has exactly two avatars: a man and a woman (Meshy models the owner supplied on 2026-12-16, `assets/avatars/`,
 * `tools/avatars/build_avatars.py`). What a person chooses is small JSON: which of the two, which animation their avatar plays
 * on their profile page, the face (eyes, brows, mouth, the face's shape and the eye and brow colours: `face.ts`) and, for the
 * woman, the top she wears (`assets/avatars/clothes/`, `tools/avatars/fit_garment.py`). Body and height stay as made.
 */
import type { BrowColorId, EyeColorId, FaceValues, LipColorId } from './face.ts';

export type Sex = 'male' | 'female';
export const SEXES: readonly Sex[] = ['male', 'female'];

/** Version 4: adds the face. Version 3: adds the worn top. Version 2: the two Meshy avatars. Version 1 (the old MakeHuman creator and the stylized bodies) is read as "this sex". */
export const CREATOR_SCHEMA_VERSION = 4;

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
export const CLOTH_IDS = ['female_top_beige_knit', 'male_sweater_taupe_knit'] as const;
export type ClothId = (typeof CLOTH_IDS)[number];

export interface AvatarCreatorConfig {
  schemaVersion: number;
  sex: Sex;
  /** The clip played on the profile page; absent = the idle clip. */
  animation?: AvatarClipId;
  /** The top that is worn; absent = none. Only a garment made for this sex is kept (`normalizeCreatorConfig`). */
  top?: ClothId;
  /** Face sliders (-1..1, 0 = as made; zeros are not stored). Absent = the face as made. */
  face?: FaceValues;
  /** Absent = the painted colour. */
  eyeColor?: EyeColorId;
  browColor?: BrowColorId;
  lipColor?: LipColorId;
  updatedAt: string;
}
