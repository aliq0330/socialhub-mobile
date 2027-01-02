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
import type { FaceExtras } from './extras.ts';
import type { HairColorId } from './hairColor.ts';
import type { SkinToneId } from './skin.ts';

export type Sex = 'male' | 'female';
export const SEXES: readonly Sex[] = ['male', 'female'];

/** Version 7: adds the face model (`faceId`). Version 6: adds the wings. Version 5: adds the bottom, shoes and hair slots. Version 4: adds the face. Version 3: adds the worn top. Version 2: the two Meshy avatars. Version 1 (the old MakeHuman creator and the stylized bodies) is read as "this sex". */
export const CREATOR_SCHEMA_VERSION = 7;

/**
 * The clips in `assets/avatars/clips.glb` (names as they are in the file, made by `tools/avatars/build_clips.py`; shown to people through
 * `avatarCreator.clip.<id>`).
 */
export const AVATAR_CLIPS = [
  'Idle', // i18n-ignore: clip name inside the GLB file
  'Relaxed', // i18n-ignore: clip name inside the GLB file
  'Hands_on_hips', // i18n-ignore: clip name inside the GLB file
  'Walk', // i18n-ignore: clip name inside the GLB file
  'Run', // i18n-ignore: clip name inside the GLB file
  'Sit', // i18n-ignore: clip name inside the GLB file
  'Sit_clap', // i18n-ignore: clip name inside the GLB file
  'Sit_laugh', // i18n-ignore: clip name inside the GLB file
  'Wave', // i18n-ignore: clip name inside the GLB file
  'Clap', // i18n-ignore: clip name inside the GLB file
  'Salute', // i18n-ignore: clip name inside the GLB file
  'Bow', // i18n-ignore: clip name inside the GLB file
  'Kiss', // i18n-ignore: clip name inside the GLB file
  'Laugh', // i18n-ignore: clip name inside the GLB file
  'Cry', // i18n-ignore: clip name inside the GLB file
  'Celebrate', // i18n-ignore: clip name inside the GLB file
  'Victory', // i18n-ignore: clip name inside the GLB file
  'Excited', // i18n-ignore: clip name inside the GLB file
  'Think', // i18n-ignore: clip name inside the GLB file
  'Yawn', // i18n-ignore: clip name inside the GLB file
  'Macarena', // i18n-ignore: clip name inside the GLB file
  'Twist', // i18n-ignore: clip name inside the GLB file
  'Ymca', // i18n-ignore: clip name inside the GLB file
  'Salsa', // i18n-ignore: clip name inside the GLB file
  'Rumba', // i18n-ignore: clip name inside the GLB file
  'Samba', // i18n-ignore: clip name inside the GLB file
  'Belly_dance', // i18n-ignore: clip name inside the GLB file
  'Hip_hop', // i18n-ignore: clip name inside the GLB file
  'Robot', // i18n-ignore: clip name inside the GLB file
  'Shuffle', // i18n-ignore: clip name inside the GLB file
  'K_pop', // i18n-ignore: clip name inside the GLB file
  'Chicken', // i18n-ignore: clip name inside the GLB file
  // the wedding
  'Yes', // i18n-ignore: clip name inside the GLB file
  'Kneel', // i18n-ignore: clip name inside the GLB file
  'Sign', // i18n-ignore: clip name inside the GLB file
  'Throw', // i18n-ignore: clip name inside the GLB file
  'Slow_dance', // i18n-ignore: clip name inside the GLB file
  'Slow_follow', // i18n-ignore: clip name inside the GLB file
] as const;
export type AvatarClipId = (typeof AVATAR_CLIPS)[number];

/** The garments in `assets/avatars/clothes/` (data: shown to people through `avatarCreator.cloth.<id>`). */
export const CLOTH_IDS = [
  'female_top_beige_knit',
  'male_sweater_taupe_knit',
  'female_top_navy_puffer_coat',
  'female_top_pink_tee',
  'female_top_green_tee',
  'female_top_yellow_tee',
  'female_top_grey_tee',
  'female_top_burgundy_tee',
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
  'female_hair_pixie',
  'female_hair_half_bun',
  'female_hair_low_bun',
  'female_hair_curly_ponytail',
  'female_hair_long_layers',
  'female_hair_half_up',
  'male_top_white_tee',
  'male_top_green_tee',
  'male_top_yellow_tee',
  'male_top_grey_tee',
  'male_top_burgundy_tee',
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
  'male_hair_curtains',
  'male_hair_messy_curls',
  'male_hair_long_waves',
  'male_hair_half_up',
  'male_hair_bun',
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
  // the boutique (tools/free-clothes/boutique.py): these cost coins
  'female_top_bridal_gown',
  'female_top_pearl_gown',
  'female_top_champagne_gown',
  'female_top_rose_gown',
  'female_top_emerald_gown',
  'female_top_midnight_gown',
  'female_top_black_blazer',
  'female_shoes_bridal_flats',
  'male_top_black_tuxedo',
  'male_top_wine_tuxedo',
  'male_top_groom_suit',
  'male_top_emerald_tuxedo',
  'male_bottom_black_dress_trousers',
  'male_shoes_white_oxfords',
  'male_top_black_tee',
  'male_top_catpa_tee',
  'male_top_varsity_jacket',
  'male_top_burgundy_varsity_jacket',
  'male_top_black_hoodie',
  'male_top_cream_hoodie',
  'male_top_sage_sweatshirt',
  'male_top_navy_sweatshirt',
  'male_bottom_baggy_jeans',
  'male_bottom_black_baggy_jeans',
  'male_bottom_black_cargo',
  'male_bottom_grey_joggers',
  'male_bottom_black_track_pants',
  'female_top_white_tee',
  'female_top_catpa_tee',
  'female_top_white_blazer',
  'female_top_leather_jacket',
  'female_top_red_leather_jacket',
  'female_top_cream_hoodie',
  'female_top_black_hoodie',
  'female_top_pink_sweater',
  'female_top_fitted_crop',
  'female_top_white_fitted_crop',
  'female_bottom_black_wide_trousers',
  'female_bottom_black_cargo',
  'female_bottom_sky_plaid_skirt',
  'female_top_varsity_jacket',
  'female_top_pink_varsity_jacket',
  'female_top_floral_dress',
  'female_bottom_baggy_jeans',
  'female_bottom_white_baggy_jeans',
  'male_shoes_chunky_sneakers',
  'male_shoes_black_chunky_sneakers',
  'female_shoes_chunky_sneakers',
  'female_shoes_pink_chunky_sneakers',
  'male_top_white_shirt',
  'male_top_check_shirt',
  'male_top_black_shirt',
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
 * The other faces in `assets/avatars/heads/` (data: shown to people through `avatarCreator.faceModel.<id>`). A face belongs to one body and
 * replaces the front of its head (`engine/faceModels.ts`); the face the body was made with has no id.
 */
export const FACE_IDS = ['male_soft', 'male_sharp', 'male_stubble', 'male_slim', 'female_mature', 'female_sweet', 'female_fierce', 'female_round'] as const;
export type FaceId = (typeof FACE_IDS)[number];

/** Beard, make-up, freckles and glasses are described in `extras.ts`. */
export interface AvatarCreatorConfig extends FaceExtras {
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
  /** Absent = the colour the hairstyle is shown in (`hairColorOf`). Only new hair takes a colour. */
  hairColor?: HairColorId;
  /** Absent = the skin as painted. */
  skinTone?: SkinToneId;
  updatedAt: string;
}
