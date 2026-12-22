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

/** Version 7: adds the face model (`faceId`). Version 6: adds the wings. Version 5: adds the bottom, shoes and hair slots. Version 4: adds the face. Version 3: adds the worn top. Version 2: the two Meshy avatars. Version 1 (the old MakeHuman creator and the stylized bodies) is read as "this sex". */
export const CREATOR_SCHEMA_VERSION = 7;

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
export const CLOTH_IDS = [
  'female_top_beige_knit',
  'male_sweater_taupe_knit',
  'female_top_navy_puffer_coat',
  'female_top_pink_tee',
  'female_top_striped_shirt',
  'female_top_camel_blazer',
  'female_top_patterned_cardigan',
  'female_top_cream_sweater',
  'female_top_burgundy_cable_knit',
  'female_top_grey_turtleneck',
  'female_top_lilac_hoodie',
  'female_top_white_blouse',
  'female_top_black_crop_tee',
  'female_bottom_blue_skinny_jeans',
  'female_bottom_denim_shorts',
  'female_bottom_black_leggings',
  'female_bottom_khaki_cargo',
  'female_bottom_cream_trousers',
  'female_bottom_embroidered_jeans',
  'female_bottom_plaid_skirt',
  'female_bottom_denim_skirt',
  'female_bottom_black_pencil_skirt',
  'female_bottom_polka_dot_skirt',
  'female_shoes_white_sneakers',
  'female_shoes_black_runners',
  'female_shoes_slip_ons',
  'female_shoes_purple_high_tops',
  'female_shoes_black_ballet_flats',
  'female_shoes_red_bow_flats',
  'female_shoes_mary_janes',
  'female_shoes_brown_monk_straps',
  'female_shoes_cream_ankle_boots',
  'female_shoes_brown_boots',
  'female_hair_long_brown',
  'female_hair_ponytail',
  'female_hair_side_braid',
  'female_hair_auburn_bob_bangs',
  'female_hair_blonde_bob',
  'female_hair_braided_updo',
  'female_hair_rose_long',
  'female_hair_wavy_ombre',
  'female_hair_lilac_bangs',
  'female_hair_messy_updo',
  'male_top_white_tee',
  'male_top_striped_shirt',
  'male_top_utility_jacket',
  'male_top_blue_shirt',
  'male_top_navy_blazer',
  'male_top_dinner_jacket',
  'male_top_navy_polo',
  'male_top_grey_hoodie',
  'male_top_charcoal_sweater',
  'male_top_green_cable_knit',
  'male_bottom_blue_jeans',
  'male_bottom_belted_jeans',
  'male_bottom_navy_trousers',
  'male_bottom_khaki_cargo',
  'male_bottom_grey_wool_trousers',
  'male_bottom_washed_jeans',
  'male_bottom_beige_chinos',
  'male_bottom_black_jeans',
  'male_bottom_khaki_shorts',
  'male_bottom_navy_shorts',
  'male_shoes_white_sneakers',
  'male_shoes_black_runners',
  'male_shoes_high_tops',
  'male_shoes_slip_ons',
  'male_shoes_trail_shoes',
  'male_shoes_brown_leather_shoes',
  'male_shoes_black_oxfords',
  'male_shoes_monk_straps',
  'male_shoes_chelsea_boots',
  'male_shoes_brown_boots',
  'male_hair_black_crop',
  'male_hair_brown_short',
  'male_hair_side_fringe',
  'male_hair_swept_back',
  'male_hair_choppy',
  'male_hair_layered',
  'male_hair_quiff',
  'male_hair_spiky',
  'male_hair_afro',
  'male_hair_slicked',
  'male_top_knight',
  'male_top_black_knight',
  'male_hair_knight_helmet',
  'male_top_spartan',
  'male_hair_spartan_helmet',
  'male_top_ninja',
  'male_shoes_war_sandals',
  'female_top_knight',
  'female_top_black_knight',
  'female_hair_knight_helmet',
  'female_top_spartan',
  'female_hair_spartan_helmet',
  'female_top_ninja',
  'female_shoes_war_sandals',
  'male_hair_dark_helmet',
  'female_hair_dragon_helmet',
  'male_top_king',
  'male_hair_king_crown',
  'male_top_royal_guard',
  'male_hair_chainmail_hood',
  'male_top_viking_tunic',
  'male_bottom_viking_trousers',
  'male_shoes_viking_boots',
  'male_hair_viking_helmet',
  'male_top_wizard',
  'male_hair_wizard_hat',
  'male_top_monk',
  'male_hair_monk_hood',
  'female_top_queen',
  'female_hair_queen_crown',
  'female_top_princess',
  'female_hair_princess_braid',
  'female_top_viking_tunic',
  'female_bottom_viking_trousers',
  'female_shoes_fur_boots',
  'female_hair_viking_helmet',
  'female_top_witch',
  'female_hair_witch_hat',
  'female_top_goddess',
  'female_hair_goddess_bun',
  'female_shoes_gold_sandals',
  'female_top_elf',
  'female_hair_elf_hair',
] as const;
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

/**
 * The other faces in `assets/avatars/faces/` (data: shown to people through `avatarCreator.faceModel.<id>`). A face belongs to one body and
 * replaces the front of its head (`engine/faceModels.ts`); the face the body was made with has no id.
 */
export const FACE_IDS = ['male_soft', 'male_sharp', 'male_stubble', 'male_slim', 'female_mature', 'female_sweet', 'female_fierce', 'female_round'] as const;
export type FaceId = (typeof FACE_IDS)[number];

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
  /** The face model; absent = the face the body was made with. Only a face made for this sex is kept. */
  faceId?: FaceId;
  /** Face sliders (-1..1, 0 = as made; zeros are not stored). Absent = the face as made. */
  face?: FaceValues;
  /** Absent = the painted colour. */
  eyeColor?: EyeColorId;
  browColor?: BrowColorId;
  lipColor?: LipColorId;
  updatedAt: string;
}
