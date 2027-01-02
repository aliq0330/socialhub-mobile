import type { ClothId, FaceId, Sex, WingId } from '../engine/types';

/** The bundled files of the two bodies without their heads (`assets/avatars/bodies/` from `tools/avatars/heads/`, the pictures from `tools/avatars/build_avatars.py`). */
export interface AvatarFiles {
  body: number;
  base: number;
  normal: number;
  mr: number;
  /** The same pictures without the straps of the underwear: worn under a top (`tools/avatars/body/straps.py`). */
  under?: { base: number; normal: number; mr: number };
}

export const AVATAR_FILES: Readonly<Record<Sex, AvatarFiles>> = {
  male: {
    body: require('../../../../../assets/avatars/bodies/male.glb'),
    base: require('../../../../../assets/avatars/male_base.jpg'),
    normal: require('../../../../../assets/avatars/male_normal.jpg'),
    mr: require('../../../../../assets/avatars/male_mr.jpg'),
  },
  female: {
    body: require('../../../../../assets/avatars/bodies/female.glb'),
    base: require('../../../../../assets/avatars/female_base.jpg'),
    normal: require('../../../../../assets/avatars/female_normal.jpg'),
    mr: require('../../../../../assets/avatars/female_mr.jpg'),
    under: {
      base: require('../../../../../assets/avatars/female_under_base.jpg'),
      normal: require('../../../../../assets/avatars/female_under_normal.jpg'),
      mr: require('../../../../../assets/avatars/female_under_mr.jpg'),
    },
  },
};

/** The skeleton and every clip (both avatars use it). */
export const CLIPS_FILE: number = require('../../../../../assets/avatars/clips.glb');
/** The movements of who works in a venue (`tools/avatars/build_staff.py`): only read where such a person is. */
export const STAFF_FILE: number = require('../../../../../assets/avatars/staff.glb');

/** What two people do together (`engine/pairs.ts`); fetched only when it is needed. */
export const PAIRS_FILE: number = require('../../../../../assets/avatars/pairs.glb');

/** The files of one garment, named as the packs list them (`CLOTHES_PACKS`; after a change run `node tools/packs.mjs`): the skinned mesh and its pictures; `alpha` only where parts of it are cut out by a picture (hair cards). */
export interface ClothFiles {
  mesh: string;
  base: string;
  normal: string;
  alpha?: string;
  /** The hair worn under a crown, a hat or a helmet: a mesh of strands that takes a colour (`tools/avatars/hair/headgear.py`). */
  under?: string;
}

/** The two pictures of strands that all hair shares. */
export const STRANDS = { base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' } as const;

/** The bundled garments (`assets/avatars/clothes/`, built by `tools/avatars/fit_garment.py`, the garment studio or `tools/free-clothes/`). */
export const CLOTH_FILES: Readonly<Record<ClothId, ClothFiles>> = {
  female_top_beige_knit: {
    mesh: 'clothes/female_top_cream_sweater.glb',
    base: 'clothes/female_top_beige_knit_base.jpg',
    normal: 'clothes/female_top_cream_sweater_normal.jpg',
  },
  male_sweater_taupe_knit: {
    mesh: 'clothes/male_top_sage_sweatshirt.glb',
    base: 'clothes/male_sweater_taupe_knit_base.jpg',
    normal: 'clothes/male_top_sage_sweatshirt_normal.jpg',
  },
  female_top_navy_puffer_coat: {
    mesh: 'clothes/female_top_navy_puffer_coat.glb',
    base: 'clothes/female_top_navy_puffer_coat_base.jpg',
    normal: 'clothes/female_top_navy_puffer_coat_normal.jpg',
  },
  female_top_pink_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_pink_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_green_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_green_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_yellow_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_yellow_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_grey_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_grey_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_burgundy_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_burgundy_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_striped_shirt: {
    mesh: 'clothes/female_top_striped_shirt.glb',
    base: 'clothes/female_top_striped_shirt_base.jpg',
    normal: 'clothes/female_top_striped_shirt_normal.jpg',
  },
  female_top_camel_blazer: {
    mesh: 'clothes/female_top_camel_blazer.glb',
    base: 'clothes/female_top_camel_blazer_base.jpg',
    normal: 'clothes/female_top_camel_blazer_normal.jpg',
  },
  female_top_patterned_cardigan: {
    mesh: 'clothes/female_top_patterned_cardigan.glb',
    base: 'clothes/female_top_patterned_cardigan_base.jpg',
    normal: 'clothes/female_top_patterned_cardigan_normal.jpg',
  },
  female_top_cream_sweater: {
    mesh: 'clothes/female_top_cream_sweater.glb',
    base: 'clothes/female_top_cream_sweater_base.jpg',
    normal: 'clothes/female_top_cream_sweater_normal.jpg',
  },
  female_top_burgundy_cable_knit: {
    mesh: 'clothes/female_top_cream_sweater.glb',
    base: 'clothes/female_top_burgundy_cable_knit_base.jpg',
    normal: 'clothes/female_top_cream_sweater_normal.jpg',
  },
  female_top_grey_turtleneck: {
    mesh: 'clothes/female_top_grey_turtleneck.glb',
    base: 'clothes/female_top_grey_turtleneck_base.jpg',
    normal: 'clothes/female_top_grey_turtleneck_normal.jpg',
  },
  female_top_lilac_hoodie: {
    mesh: 'clothes/female_top_lilac_hoodie.glb',
    base: 'clothes/female_top_lilac_hoodie_base.jpg',
    normal: 'clothes/female_top_lilac_hoodie_normal.jpg',
  },
  female_top_white_blouse: {
    mesh: 'clothes/female_top_white_blouse.glb',
    base: 'clothes/female_top_white_blouse_base.jpg',
    normal: 'clothes/female_top_white_blouse_normal.jpg',
  },
  female_top_black_crop_tee: {
    mesh: 'clothes/female_top_black_crop_tee.glb',
    base: 'clothes/female_top_black_crop_tee_base.jpg',
    normal: 'clothes/female_top_black_crop_tee_normal.jpg',
  },
  female_bottom_blue_skinny_jeans: {
    mesh: 'clothes/female_bottom_blue_skinny_jeans.glb',
    base: 'clothes/female_bottom_blue_skinny_jeans_base.jpg',
    normal: 'clothes/female_bottom_blue_skinny_jeans_normal.jpg',
  },
  female_bottom_denim_shorts: {
    mesh: 'clothes/female_bottom_denim_shorts.glb',
    base: 'clothes/female_bottom_denim_shorts_base.jpg',
    normal: 'clothes/female_bottom_denim_shorts_normal.jpg',
  },
  female_bottom_black_leggings: {
    mesh: 'clothes/female_bottom_black_leggings.glb',
    base: 'clothes/female_bottom_black_leggings_base.jpg',
    normal: 'clothes/female_bottom_black_leggings_normal.jpg',
  },
  female_bottom_khaki_cargo: {
    mesh: 'clothes/female_bottom_khaki_cargo.glb',
    base: 'clothes/female_bottom_khaki_cargo_base.jpg',
    normal: 'clothes/female_bottom_khaki_cargo_normal.jpg',
  },
  female_bottom_cream_trousers: {
    mesh: 'clothes/female_bottom_cream_trousers.glb',
    base: 'clothes/female_bottom_cream_trousers_base.jpg',
    normal: 'clothes/female_bottom_cream_trousers_normal.jpg',
  },
  female_bottom_embroidered_jeans: {
    mesh: 'clothes/female_bottom_embroidered_jeans.glb',
    base: 'clothes/female_bottom_embroidered_jeans_base.jpg',
    normal: 'clothes/female_bottom_embroidered_jeans_normal.jpg',
  },
  female_bottom_plaid_skirt: {
    mesh: 'clothes/female_bottom_plaid_skirt.glb',
    base: 'clothes/female_bottom_plaid_skirt_base.jpg',
    normal: 'clothes/female_bottom_plaid_skirt_normal.jpg',
  },
  female_bottom_denim_skirt: {
    mesh: 'clothes/female_bottom_denim_skirt.glb',
    base: 'clothes/female_bottom_denim_skirt_base.jpg',
    normal: 'clothes/female_bottom_denim_skirt_normal.jpg',
  },
  female_bottom_black_pencil_skirt: {
    mesh: 'clothes/female_bottom_black_pencil_skirt.glb',
    base: 'clothes/female_bottom_black_pencil_skirt_base.jpg',
    normal: 'clothes/female_bottom_black_pencil_skirt_normal.jpg',
  },
  female_bottom_polka_dot_skirt: {
    mesh: 'clothes/female_bottom_polka_dot_skirt.glb',
    base: 'clothes/female_bottom_polka_dot_skirt_base.jpg',
    normal: 'clothes/female_bottom_polka_dot_skirt_normal.jpg',
  },
  female_shoes_white_sneakers: {
    mesh: 'clothes/female_shoes_white_sneakers.glb',
    base: 'clothes/female_shoes_white_sneakers_base.jpg',
    normal: 'clothes/female_shoes_white_sneakers_normal.jpg',
  },
  female_shoes_black_runners: {
    mesh: 'clothes/female_shoes_black_runners.glb',
    base: 'clothes/female_shoes_black_runners_base.jpg',
    normal: 'clothes/female_shoes_black_runners_normal.jpg',
  },
  female_shoes_slip_ons: {
    mesh: 'clothes/female_shoes_slip_ons.glb',
    base: 'clothes/female_shoes_slip_ons_base.jpg',
    normal: 'clothes/female_shoes_slip_ons_normal.jpg',
  },
  female_shoes_purple_high_tops: {
    mesh: 'clothes/female_shoes_purple_high_tops.glb',
    base: 'clothes/female_shoes_purple_high_tops_base.jpg',
    normal: 'clothes/female_shoes_purple_high_tops_normal.jpg',
  },
  female_shoes_black_ballet_flats: {
    mesh: 'clothes/female_shoes_black_ballet_flats.glb',
    base: 'clothes/female_shoes_black_ballet_flats_base.jpg',
    normal: 'clothes/female_shoes_black_ballet_flats_normal.jpg',
  },
  female_shoes_red_bow_flats: {
    mesh: 'clothes/female_shoes_red_bow_flats.glb',
    base: 'clothes/female_shoes_red_bow_flats_base.jpg',
    normal: 'clothes/female_shoes_red_bow_flats_normal.jpg',
  },
  female_shoes_mary_janes: {
    mesh: 'clothes/female_shoes_mary_janes.glb',
    base: 'clothes/female_shoes_mary_janes_base.jpg',
    normal: 'clothes/female_shoes_mary_janes_normal.jpg',
  },
  female_shoes_brown_monk_straps: {
    mesh: 'clothes/female_shoes_brown_monk_straps.glb',
    base: 'clothes/female_shoes_brown_monk_straps_base.jpg',
    normal: 'clothes/female_shoes_brown_monk_straps_normal.jpg',
  },
  female_shoes_cream_ankle_boots: {
    mesh: 'clothes/female_shoes_cream_ankle_boots.glb',
    base: 'clothes/female_shoes_cream_ankle_boots_base.jpg',
    normal: 'clothes/female_shoes_cream_ankle_boots_normal.jpg',
  },
  female_shoes_brown_boots: {
    mesh: 'clothes/female_shoes_brown_boots.glb',
    base: 'clothes/female_shoes_brown_boots_base.jpg',
    normal: 'clothes/female_shoes_brown_boots_normal.jpg',
  },
  female_hair_long_brown: { mesh: 'clothes/female_hair_long_brown.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_ponytail: { mesh: 'clothes/female_hair_ponytail.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_side_braid: { mesh: 'clothes/female_hair_side_braid.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_auburn_bob_bangs: { mesh: 'clothes/female_hair_auburn_bob_bangs.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_blonde_bob: { mesh: 'clothes/female_hair_blonde_bob.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_braided_updo: { mesh: 'clothes/female_hair_braided_updo.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_rose_long: { mesh: 'clothes/female_hair_rose_long.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_wavy_ombre: { mesh: 'clothes/female_hair_wavy_ombre.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_lilac_bangs: { mesh: 'clothes/female_hair_lilac_bangs.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_messy_updo: { mesh: 'clothes/female_hair_messy_updo.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_pixie: { mesh: 'clothes/female_hair_pixie.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_half_bun: { mesh: 'clothes/female_hair_half_bun.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_low_bun: { mesh: 'clothes/female_hair_low_bun.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_curly_ponytail: { mesh: 'clothes/female_hair_curly_ponytail.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_long_layers: { mesh: 'clothes/female_hair_long_layers.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  female_hair_half_up: { mesh: 'clothes/female_hair_half_up.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_top_white_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_white_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_green_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_green_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_yellow_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_yellow_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_grey_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_grey_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_burgundy_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_burgundy_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_striped_shirt: {
    mesh: 'clothes/male_top_striped_shirt.glb',
    base: 'clothes/male_top_striped_shirt_base.jpg',
    normal: 'clothes/male_top_striped_shirt_normal.jpg',
  },
  male_top_utility_jacket: {
    mesh: 'clothes/male_top_utility_jacket.glb',
    base: 'clothes/male_top_utility_jacket_base.jpg',
    normal: 'clothes/male_top_utility_jacket_normal.jpg',
  },
  male_top_blue_shirt: {
    mesh: 'clothes/male_top_blue_shirt.glb',
    base: 'clothes/male_top_blue_shirt_base.jpg',
    normal: 'clothes/male_top_blue_shirt_normal.jpg',
  },
  male_top_navy_blazer: {
    mesh: 'clothes/male_top_groom_suit.glb',
    base: 'clothes/male_top_navy_blazer_base.jpg',
    normal: 'clothes/male_top_groom_suit_normal.jpg',
  },
  male_top_dinner_jacket: {
    mesh: 'clothes/male_top_groom_suit.glb',
    base: 'clothes/male_top_dinner_jacket_base.jpg',
    normal: 'clothes/male_top_groom_suit_normal.jpg',
  },
  male_top_navy_polo: {
    mesh: 'clothes/male_top_navy_polo.glb',
    base: 'clothes/male_top_navy_polo_base.jpg',
    normal: 'clothes/male_top_navy_polo_normal.jpg',
  },
  male_top_grey_hoodie: {
    mesh: 'clothes/male_top_grey_hoodie.glb',
    base: 'clothes/male_top_grey_hoodie_base.jpg',
    normal: 'clothes/male_top_grey_hoodie_normal.jpg',
  },
  male_top_charcoal_sweater: {
    mesh: 'clothes/male_top_sage_sweatshirt.glb',
    base: 'clothes/male_top_charcoal_sweater_base.jpg',
    normal: 'clothes/male_top_sage_sweatshirt_normal.jpg',
  },
  male_top_green_cable_knit: {
    mesh: 'clothes/male_top_sage_sweatshirt.glb',
    base: 'clothes/male_top_green_cable_knit_base.jpg',
    normal: 'clothes/male_top_sage_sweatshirt_normal.jpg',
  },
  male_bottom_blue_jeans: {
    mesh: 'clothes/male_bottom_blue_jeans.glb',
    base: 'clothes/male_bottom_blue_jeans_base.jpg',
    normal: 'clothes/male_bottom_blue_jeans_normal.jpg',
  },
  male_bottom_belted_jeans: {
    mesh: 'clothes/male_bottom_belted_jeans.glb',
    base: 'clothes/male_bottom_belted_jeans_base.jpg',
    normal: 'clothes/male_bottom_belted_jeans_normal.jpg',
  },
  male_bottom_navy_trousers: {
    mesh: 'clothes/male_bottom_navy_trousers.glb',
    base: 'clothes/male_bottom_navy_trousers_base.jpg',
    normal: 'clothes/male_bottom_navy_trousers_normal.jpg',
  },
  male_bottom_khaki_cargo: {
    mesh: 'clothes/male_bottom_khaki_cargo.glb',
    base: 'clothes/male_bottom_khaki_cargo_base.jpg',
    normal: 'clothes/male_bottom_khaki_cargo_normal.jpg',
  },
  male_bottom_grey_wool_trousers: {
    mesh: 'clothes/male_bottom_grey_wool_trousers.glb',
    base: 'clothes/male_bottom_grey_wool_trousers_base.jpg',
    normal: 'clothes/male_bottom_grey_wool_trousers_normal.jpg',
  },
  male_bottom_washed_jeans: {
    mesh: 'clothes/male_bottom_washed_jeans.glb',
    base: 'clothes/male_bottom_washed_jeans_base.jpg',
    normal: 'clothes/male_bottom_washed_jeans_normal.jpg',
  },
  male_bottom_beige_chinos: {
    mesh: 'clothes/male_bottom_beige_chinos.glb',
    base: 'clothes/male_bottom_beige_chinos_base.jpg',
    normal: 'clothes/male_bottom_beige_chinos_normal.jpg',
  },
  male_bottom_black_jeans: {
    mesh: 'clothes/male_bottom_black_jeans.glb',
    base: 'clothes/male_bottom_black_jeans_base.jpg',
    normal: 'clothes/male_bottom_black_jeans_normal.jpg',
  },
  male_bottom_khaki_shorts: {
    mesh: 'clothes/male_bottom_khaki_shorts.glb',
    base: 'clothes/male_bottom_khaki_shorts_base.jpg',
    normal: 'clothes/male_bottom_khaki_shorts_normal.jpg',
  },
  male_bottom_navy_shorts: {
    mesh: 'clothes/male_bottom_khaki_shorts.glb',
    base: 'clothes/male_bottom_navy_shorts_base.jpg',
    normal: 'clothes/male_bottom_khaki_shorts_normal.jpg',
  },
  male_shoes_white_sneakers: {
    mesh: 'clothes/male_shoes_white_sneakers.glb',
    base: 'clothes/male_shoes_white_sneakers_base.jpg',
    normal: 'clothes/male_shoes_white_sneakers_normal.jpg',
  },
  male_shoes_black_runners: {
    mesh: 'clothes/male_shoes_black_runners.glb',
    base: 'clothes/male_shoes_black_runners_base.jpg',
    normal: 'clothes/male_shoes_black_runners_normal.jpg',
  },
  male_shoes_high_tops: {
    mesh: 'clothes/male_shoes_high_tops.glb',
    base: 'clothes/male_shoes_high_tops_base.jpg',
    normal: 'clothes/male_shoes_high_tops_normal.jpg',
  },
  male_shoes_slip_ons: {
    mesh: 'clothes/male_shoes_slip_ons.glb',
    base: 'clothes/male_shoes_slip_ons_base.jpg',
    normal: 'clothes/male_shoes_slip_ons_normal.jpg',
  },
  male_shoes_trail_shoes: {
    mesh: 'clothes/male_shoes_trail_shoes.glb',
    base: 'clothes/male_shoes_trail_shoes_base.jpg',
    normal: 'clothes/male_shoes_trail_shoes_normal.jpg',
  },
  male_shoes_brown_leather_shoes: {
    mesh: 'clothes/male_shoes_brown_leather_shoes.glb',
    base: 'clothes/male_shoes_brown_leather_shoes_base.jpg',
    normal: 'clothes/male_shoes_brown_leather_shoes_normal.jpg',
  },
  male_shoes_black_oxfords: {
    mesh: 'clothes/male_shoes_black_oxfords.glb',
    base: 'clothes/male_shoes_black_oxfords_base.jpg',
    normal: 'clothes/male_shoes_black_oxfords_normal.jpg',
  },
  male_shoes_monk_straps: {
    mesh: 'clothes/male_shoes_monk_straps.glb',
    base: 'clothes/male_shoes_monk_straps_base.jpg',
    normal: 'clothes/male_shoes_monk_straps_normal.jpg',
  },
  male_shoes_chelsea_boots: {
    mesh: 'clothes/male_shoes_chelsea_boots.glb',
    base: 'clothes/male_shoes_chelsea_boots_base.jpg',
    normal: 'clothes/male_shoes_chelsea_boots_normal.jpg',
  },
  male_shoes_brown_boots: {
    mesh: 'clothes/male_shoes_brown_boots.glb',
    base: 'clothes/male_shoes_brown_boots_base.jpg',
    normal: 'clothes/male_shoes_brown_boots_normal.jpg',
  },
  male_hair_black_crop: { mesh: 'clothes/male_hair_black_crop.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_brown_short: { mesh: 'clothes/male_hair_brown_short.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_side_fringe: { mesh: 'clothes/male_hair_side_fringe.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_swept_back: { mesh: 'clothes/male_hair_swept_back.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_choppy: { mesh: 'clothes/male_hair_choppy.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_layered: { mesh: 'clothes/male_hair_layered.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_quiff: { mesh: 'clothes/male_hair_quiff.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_spiky: { mesh: 'clothes/male_hair_spiky.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_afro: { mesh: 'clothes/male_hair_afro.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_slicked: { mesh: 'clothes/male_hair_slicked.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_curtains: { mesh: 'clothes/male_hair_curtains.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_messy_curls: { mesh: 'clothes/male_hair_messy_curls.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_long_waves: { mesh: 'clothes/male_hair_long_waves.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_half_up: { mesh: 'clothes/male_hair_half_up.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_hair_bun: { mesh: 'clothes/male_hair_bun.glb', base: 'clothes/hair_strands_base.jpg', normal: 'clothes/hair_strands_normal.jpg' },
  male_top_knight: {
    mesh: 'clothes/male_top_knight.glb',
    base: 'clothes/male_top_knight_base.jpg',
    normal: 'clothes/male_top_knight_normal.jpg',
  },
  male_top_black_knight: {
    mesh: 'clothes/male_top_black_knight.glb',
    base: 'clothes/male_top_black_knight_base.jpg',
    normal: 'clothes/male_top_black_knight_normal.jpg',
  },
  male_hair_knight_helmet: {
    mesh: 'clothes/male_hair_knight_helmet.glb',
    base: 'clothes/male_hair_knight_helmet_base.jpg',
    normal: 'clothes/male_hair_knight_helmet_normal.jpg',
  },
  male_top_spartan: {
    mesh: 'clothes/male_top_spartan.glb',
    base: 'clothes/male_top_spartan_base.jpg',
    normal: 'clothes/male_top_spartan_normal.jpg',
  },
  male_hair_spartan_helmet: {
    mesh: 'clothes/male_hair_spartan_helmet.glb',
    base: 'clothes/male_hair_spartan_helmet_base.jpg',
    normal: 'clothes/male_hair_spartan_helmet_normal.jpg',
    alpha: 'clothes/male_hair_spartan_helmet_alpha.png',
  },
  male_top_ninja: {
    mesh: 'clothes/male_top_ninja.glb',
    base: 'clothes/male_top_ninja_base.jpg',
    normal: 'clothes/male_top_ninja_normal.jpg',
  },
  male_shoes_war_sandals: {
    mesh: 'clothes/male_shoes_war_sandals.glb',
    base: 'clothes/male_shoes_war_sandals_base.jpg',
    normal: 'clothes/male_shoes_war_sandals_normal.jpg',
  },
  female_top_knight: {
    mesh: 'clothes/female_top_knight.glb',
    base: 'clothes/female_top_knight_base.jpg',
    normal: 'clothes/female_top_knight_normal.jpg',
  },
  female_top_black_knight: {
    mesh: 'clothes/female_top_black_knight.glb',
    base: 'clothes/female_top_black_knight_base.jpg',
    normal: 'clothes/female_top_black_knight_normal.jpg',
  },
  female_hair_knight_helmet: {
    mesh: 'clothes/female_hair_knight_helmet.glb',
    base: 'clothes/female_hair_knight_helmet_base.jpg',
    normal: 'clothes/female_hair_knight_helmet_normal.jpg',
  },
  female_top_spartan: {
    mesh: 'clothes/female_top_spartan.glb',
    base: 'clothes/female_top_spartan_base.jpg',
    normal: 'clothes/female_top_spartan_normal.jpg',
  },
  female_hair_spartan_helmet: {
    mesh: 'clothes/female_hair_spartan_helmet.glb',
    base: 'clothes/female_hair_spartan_helmet_base.jpg',
    normal: 'clothes/female_hair_spartan_helmet_normal.jpg',
    alpha: 'clothes/female_hair_spartan_helmet_alpha.png',
  },
  female_top_ninja: {
    mesh: 'clothes/female_top_ninja.glb',
    base: 'clothes/female_top_ninja_base.jpg',
    normal: 'clothes/female_top_ninja_normal.jpg',
  },
  female_shoes_war_sandals: {
    mesh: 'clothes/female_shoes_war_sandals.glb',
    base: 'clothes/female_shoes_war_sandals_base.jpg',
    normal: 'clothes/female_shoes_war_sandals_normal.jpg',
  },
  male_hair_dark_helmet: {
    mesh: 'clothes/male_hair_dark_helmet.glb',
    base: 'clothes/male_hair_dark_helmet_base.jpg',
    normal: 'clothes/male_hair_dark_helmet_normal.jpg',
  },
  female_hair_dragon_helmet: {
    mesh: 'clothes/female_hair_dragon_helmet.glb',
    base: 'clothes/female_hair_dragon_helmet_base.jpg',
    normal: 'clothes/female_hair_dragon_helmet_normal.jpg',
  },
  male_top_king: {
    mesh: 'clothes/male_top_king.glb',
    base: 'clothes/male_top_king_base.jpg',
    normal: 'clothes/male_top_king_normal.jpg',
  },
  male_hair_king_crown: {
    mesh: 'clothes/male_hair_king_crown.glb',
    base: 'clothes/male_hair_king_crown_base.jpg',
    normal: 'clothes/male_hair_king_crown_normal.jpg',
    under: 'clothes/male_hair_king_crown_under.glb',
  },
  male_top_royal_guard: {
    mesh: 'clothes/male_top_royal_guard.glb',
    base: 'clothes/male_top_royal_guard_base.jpg',
    normal: 'clothes/male_top_royal_guard_normal.jpg',
  },
  male_hair_chainmail_hood: {
    mesh: 'clothes/male_hair_chainmail_hood.glb',
    base: 'clothes/male_hair_chainmail_hood_base.jpg',
    normal: 'clothes/male_hair_chainmail_hood_normal.jpg',
  },
  male_top_viking_tunic: {
    mesh: 'clothes/male_top_viking_tunic.glb',
    base: 'clothes/male_top_viking_tunic_base.jpg',
    normal: 'clothes/male_top_viking_tunic_normal.jpg',
  },
  male_bottom_viking_trousers: {
    mesh: 'clothes/male_bottom_viking_trousers.glb',
    base: 'clothes/male_bottom_viking_trousers_base.jpg',
    normal: 'clothes/male_bottom_viking_trousers_normal.jpg',
  },
  male_shoes_viking_boots: {
    mesh: 'clothes/male_shoes_viking_boots.glb',
    base: 'clothes/male_shoes_viking_boots_base.jpg',
    normal: 'clothes/male_shoes_viking_boots_normal.jpg',
  },
  male_hair_viking_helmet: {
    mesh: 'clothes/male_hair_viking_helmet.glb',
    base: 'clothes/male_hair_viking_helmet_base.jpg',
    normal: 'clothes/male_hair_viking_helmet_normal.jpg',
    under: 'clothes/male_hair_viking_helmet_under.glb',
  },
  male_top_wizard: {
    mesh: 'clothes/male_top_wizard.glb',
    base: 'clothes/male_top_wizard_base.jpg',
    normal: 'clothes/male_top_wizard_normal.jpg',
  },
  male_hair_wizard_hat: {
    mesh: 'clothes/male_hair_wizard_hat.glb',
    base: 'clothes/male_hair_wizard_hat_base.jpg',
    normal: 'clothes/male_hair_wizard_hat_normal.jpg',
    under: 'clothes/male_hair_wizard_hat_under.glb',
  },
  male_top_monk: {
    mesh: 'clothes/male_top_monk.glb',
    base: 'clothes/male_top_monk_base.jpg',
    normal: 'clothes/male_top_monk_normal.jpg',
  },
  male_hair_monk_hood: {
    mesh: 'clothes/male_hair_monk_hood.glb',
    base: 'clothes/male_hair_monk_hood_base.jpg',
    normal: 'clothes/male_hair_monk_hood_normal.jpg',
  },
  female_top_queen: {
    mesh: 'clothes/female_top_queen.glb',
    base: 'clothes/female_top_queen_base.jpg',
    normal: 'clothes/female_top_queen_normal.jpg',
  },
  female_hair_queen_crown: {
    mesh: 'clothes/female_hair_queen_crown.glb',
    base: 'clothes/female_hair_queen_crown_base.jpg',
    normal: 'clothes/female_hair_queen_crown_normal.jpg',
    under: 'clothes/female_hair_auburn_bob_bangs.glb',
  },
  female_top_princess: {
    mesh: 'clothes/female_top_princess.glb',
    base: 'clothes/female_top_princess_base.jpg',
    normal: 'clothes/female_top_princess_normal.jpg',
    alpha: 'clothes/female_top_princess_alpha.png',
  },
  female_hair_princess_braid: {
    mesh: 'clothes/female_hair_princess_braid.glb',
    base: 'clothes/female_hair_princess_braid_base.jpg',
    normal: 'clothes/female_hair_princess_braid_normal.jpg',
    under: 'clothes/female_hair_side_braid.glb',
  },
  female_top_viking_tunic: {
    mesh: 'clothes/female_top_viking_tunic.glb',
    base: 'clothes/female_top_viking_tunic_base.jpg',
    normal: 'clothes/female_top_viking_tunic_normal.jpg',
  },
  female_bottom_viking_trousers: {
    mesh: 'clothes/female_bottom_viking_trousers.glb',
    base: 'clothes/female_bottom_viking_trousers_base.jpg',
    normal: 'clothes/female_bottom_viking_trousers_normal.jpg',
  },
  female_shoes_fur_boots: {
    mesh: 'clothes/female_shoes_fur_boots.glb',
    base: 'clothes/female_shoes_fur_boots_base.jpg',
    normal: 'clothes/female_shoes_fur_boots_normal.jpg',
  },
  female_hair_viking_helmet: {
    mesh: 'clothes/female_hair_viking_helmet.glb',
    base: 'clothes/female_hair_viking_helmet_base.jpg',
    normal: 'clothes/female_hair_viking_helmet_normal.jpg',
    under: 'clothes/female_hair_viking_helmet_under.glb',
  },
  female_top_witch: {
    mesh: 'clothes/female_top_witch.glb',
    base: 'clothes/female_top_witch_base.jpg',
    normal: 'clothes/female_top_witch_normal.jpg',
  },
  female_hair_witch_hat: {
    mesh: 'clothes/female_hair_witch_hat.glb',
    base: 'clothes/female_hair_witch_hat_base.jpg',
    normal: 'clothes/female_hair_witch_hat_normal.jpg',
    under: 'clothes/female_hair_witch_hat_under.glb',
  },
  female_top_goddess: {
    mesh: 'clothes/female_top_goddess.glb',
    base: 'clothes/female_top_goddess_base.jpg',
    normal: 'clothes/female_top_goddess_normal.jpg',
  },
  female_hair_goddess_bun: {
    mesh: 'clothes/female_hair_goddess_bun.glb',
    base: 'clothes/female_hair_goddess_bun_base.jpg',
    normal: 'clothes/female_hair_goddess_bun_normal.jpg',
    under: 'clothes/female_hair_braided_updo.glb',
  },
  female_shoes_gold_sandals: {
    mesh: 'clothes/female_shoes_gold_sandals.glb',
    base: 'clothes/female_shoes_gold_sandals_base.jpg',
    normal: 'clothes/female_shoes_gold_sandals_normal.jpg',
  },
  female_top_bridal_gown: {
    mesh: 'clothes/female_top_bridal_gown.glb',
    base: 'clothes/female_top_bridal_gown_base.jpg',
    normal: 'clothes/female_top_bridal_gown_normal.jpg',
  },
  female_top_pearl_gown: {
    mesh: 'clothes/female_top_pearl_gown.glb',
    base: 'clothes/female_top_pearl_gown_base.jpg',
    normal: 'clothes/female_top_pearl_gown_normal.jpg',
  },
  female_top_champagne_gown: {
    mesh: 'clothes/female_top_champagne_gown.glb',
    base: 'clothes/female_top_champagne_gown_base.jpg',
    normal: 'clothes/female_top_champagne_gown_normal.jpg',
  },
  female_top_rose_gown: {
    mesh: 'clothes/female_top_bridal_gown.glb',
    base: 'clothes/female_top_rose_gown_base.jpg',
    normal: 'clothes/female_top_bridal_gown_normal.jpg',
  },
  female_top_emerald_gown: {
    mesh: 'clothes/female_top_champagne_gown.glb',
    base: 'clothes/female_top_emerald_gown_base.jpg',
    normal: 'clothes/female_top_champagne_gown_normal.jpg',
  },
  female_top_midnight_gown: {
    mesh: 'clothes/female_top_pearl_gown.glb',
    base: 'clothes/female_top_midnight_gown_base.jpg',
    normal: 'clothes/female_top_pearl_gown_normal.jpg',
  },
  female_top_black_blazer: {
    mesh: 'clothes/female_top_camel_blazer.glb',
    base: 'clothes/female_top_black_blazer_base.jpg',
    normal: 'clothes/female_top_camel_blazer_normal.jpg',
  },
  female_shoes_bridal_flats: {
    mesh: 'clothes/female_shoes_black_ballet_flats.glb',
    base: 'clothes/female_shoes_bridal_flats_base.jpg',
    normal: 'clothes/female_shoes_black_ballet_flats_normal.jpg',
  },
  male_top_black_tuxedo: {
    mesh: 'clothes/male_top_groom_suit.glb',
    base: 'clothes/male_top_black_tuxedo_base.jpg',
    normal: 'clothes/male_top_groom_suit_normal.jpg',
  },
  male_top_wine_tuxedo: {
    mesh: 'clothes/male_top_groom_suit.glb',
    base: 'clothes/male_top_wine_tuxedo_base.jpg',
    normal: 'clothes/male_top_groom_suit_normal.jpg',
  },
  male_top_groom_suit: {
    mesh: 'clothes/male_top_groom_suit.glb',
    base: 'clothes/male_top_groom_suit_base.jpg',
    normal: 'clothes/male_top_groom_suit_normal.jpg',
  },
  male_top_emerald_tuxedo: {
    mesh: 'clothes/male_top_groom_suit.glb',
    base: 'clothes/male_top_emerald_tuxedo_base.jpg',
    normal: 'clothes/male_top_groom_suit_normal.jpg',
  },
  male_bottom_black_dress_trousers: {
    mesh: 'clothes/male_bottom_navy_trousers.glb',
    base: 'clothes/male_bottom_black_dress_trousers_base.jpg',
    normal: 'clothes/male_bottom_navy_trousers_normal.jpg',
  },
  male_shoes_white_oxfords: {
    mesh: 'clothes/male_shoes_black_oxfords.glb',
    base: 'clothes/male_shoes_white_oxfords_base.jpg',
    normal: 'clothes/male_shoes_black_oxfords_normal.jpg',
  },
  female_top_elf: {
    mesh: 'clothes/female_top_elf.glb',
    base: 'clothes/female_top_elf_base.jpg',
    normal: 'clothes/female_top_elf_normal.jpg',
  },
  female_hair_elf_hair: {
    mesh: 'clothes/female_hair_elf_hair.glb',
    base: 'clothes/female_hair_elf_hair_base.jpg',
    normal: 'clothes/female_hair_elf_hair_normal.jpg',
    under: 'clothes/female_hair_half_up.glb',
  },
  male_top_black_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_black_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_catpa_tee: {
    mesh: 'clothes/male_top_white_tee.glb',
    base: 'clothes/male_top_catpa_tee_base.jpg',
    normal: 'clothes/male_top_white_tee_normal.jpg',
  },
  male_top_varsity_jacket: {
    mesh: 'clothes/male_top_varsity_jacket.glb',
    base: 'clothes/male_top_varsity_jacket_base.jpg',
    normal: 'clothes/male_top_varsity_jacket_normal.jpg',
  },
  male_top_burgundy_varsity_jacket: {
    mesh: 'clothes/male_top_varsity_jacket.glb',
    base: 'clothes/male_top_burgundy_varsity_jacket_base.jpg',
    normal: 'clothes/male_top_varsity_jacket_normal.jpg',
  },
  male_top_black_hoodie: {
    mesh: 'clothes/male_top_grey_hoodie.glb',
    base: 'clothes/male_top_black_hoodie_base.jpg',
    normal: 'clothes/male_top_grey_hoodie_normal.jpg',
  },
  male_top_cream_hoodie: {
    mesh: 'clothes/male_top_grey_hoodie.glb',
    base: 'clothes/male_top_cream_hoodie_base.jpg',
    normal: 'clothes/male_top_grey_hoodie_normal.jpg',
  },
  male_top_sage_sweatshirt: {
    mesh: 'clothes/male_top_sage_sweatshirt.glb',
    base: 'clothes/male_top_sage_sweatshirt_base.jpg',
    normal: 'clothes/male_top_sage_sweatshirt_normal.jpg',
  },
  male_top_navy_sweatshirt: {
    mesh: 'clothes/male_top_sage_sweatshirt.glb',
    base: 'clothes/male_top_navy_sweatshirt_base.jpg',
    normal: 'clothes/male_top_sage_sweatshirt_normal.jpg',
  },
  male_bottom_baggy_jeans: {
    mesh: 'clothes/male_bottom_baggy_jeans.glb',
    base: 'clothes/male_bottom_baggy_jeans_base.jpg',
    normal: 'clothes/male_bottom_baggy_jeans_normal.jpg',
  },
  male_bottom_black_baggy_jeans: {
    mesh: 'clothes/male_bottom_baggy_jeans.glb',
    base: 'clothes/male_bottom_black_baggy_jeans_base.jpg',
    normal: 'clothes/male_bottom_baggy_jeans_normal.jpg',
  },
  male_bottom_black_cargo: {
    mesh: 'clothes/male_bottom_khaki_cargo.glb',
    base: 'clothes/male_bottom_black_cargo_base.jpg',
    normal: 'clothes/male_bottom_khaki_cargo_normal.jpg',
  },
  male_bottom_grey_joggers: {
    mesh: 'clothes/male_bottom_grey_joggers.glb',
    base: 'clothes/male_bottom_grey_joggers_base.jpg',
    normal: 'clothes/male_bottom_grey_joggers_normal.jpg',
  },
  male_bottom_black_track_pants: {
    mesh: 'clothes/male_bottom_grey_joggers.glb',
    base: 'clothes/male_bottom_black_track_pants_base.jpg',
    normal: 'clothes/male_bottom_grey_joggers_normal.jpg',
  },
  female_top_white_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_white_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_catpa_tee: {
    mesh: 'clothes/female_top_pink_tee.glb',
    base: 'clothes/female_top_catpa_tee_base.jpg',
    normal: 'clothes/female_top_pink_tee_normal.jpg',
  },
  female_top_white_blazer: {
    mesh: 'clothes/female_top_camel_blazer.glb',
    base: 'clothes/female_top_white_blazer_base.jpg',
    normal: 'clothes/female_top_camel_blazer_normal.jpg',
  },
  female_top_leather_jacket: {
    mesh: 'clothes/female_top_leather_jacket.glb',
    base: 'clothes/female_top_leather_jacket_base.jpg',
    normal: 'clothes/female_top_leather_jacket_normal.jpg',
  },
  female_top_red_leather_jacket: {
    mesh: 'clothes/female_top_leather_jacket.glb',
    base: 'clothes/female_top_red_leather_jacket_base.jpg',
    normal: 'clothes/female_top_leather_jacket_normal.jpg',
  },
  female_top_cream_hoodie: {
    mesh: 'clothes/female_top_lilac_hoodie.glb',
    base: 'clothes/female_top_cream_hoodie_base.jpg',
    normal: 'clothes/female_top_lilac_hoodie_normal.jpg',
  },
  female_top_black_hoodie: {
    mesh: 'clothes/female_top_lilac_hoodie.glb',
    base: 'clothes/female_top_black_hoodie_base.jpg',
    normal: 'clothes/female_top_lilac_hoodie_normal.jpg',
  },
  female_top_pink_sweater: {
    mesh: 'clothes/female_top_cream_sweater.glb',
    base: 'clothes/female_top_pink_sweater_base.jpg',
    normal: 'clothes/female_top_cream_sweater_normal.jpg',
  },
  female_top_fitted_crop: {
    mesh: 'clothes/female_top_fitted_crop.glb',
    base: 'clothes/female_top_fitted_crop_base.jpg',
    normal: 'clothes/female_top_fitted_crop_normal.jpg',
  },
  female_top_white_fitted_crop: {
    mesh: 'clothes/female_top_fitted_crop.glb',
    base: 'clothes/female_top_white_fitted_crop_base.jpg',
    normal: 'clothes/female_top_fitted_crop_normal.jpg',
  },
  female_bottom_black_wide_trousers: {
    mesh: 'clothes/female_bottom_cream_trousers.glb',
    base: 'clothes/female_bottom_black_wide_trousers_base.jpg',
    normal: 'clothes/female_bottom_cream_trousers_normal.jpg',
  },
  female_bottom_black_cargo: {
    mesh: 'clothes/female_bottom_khaki_cargo.glb',
    base: 'clothes/female_bottom_black_cargo_base.jpg',
    normal: 'clothes/female_bottom_khaki_cargo_normal.jpg',
  },
  female_bottom_sky_plaid_skirt: {
    mesh: 'clothes/female_bottom_sky_plaid_skirt.glb',
    base: 'clothes/female_bottom_sky_plaid_skirt_base.jpg',
    normal: 'clothes/female_bottom_sky_plaid_skirt_normal.jpg',
  },
  female_top_varsity_jacket: {
    mesh: 'clothes/female_top_varsity_jacket.glb',
    base: 'clothes/female_top_varsity_jacket_base.jpg',
    normal: 'clothes/female_top_varsity_jacket_normal.jpg',
  },
  female_top_pink_varsity_jacket: {
    mesh: 'clothes/female_top_varsity_jacket.glb',
    base: 'clothes/female_top_pink_varsity_jacket_base.jpg',
    normal: 'clothes/female_top_varsity_jacket_normal.jpg',
  },
  female_top_floral_dress: {
    mesh: 'clothes/female_top_floral_dress.glb',
    base: 'clothes/female_top_floral_dress_base.jpg',
    normal: 'clothes/female_top_floral_dress_normal.jpg',
  },
  female_bottom_baggy_jeans: {
    mesh: 'clothes/female_bottom_baggy_jeans.glb',
    base: 'clothes/female_bottom_baggy_jeans_base.jpg',
    normal: 'clothes/female_bottom_baggy_jeans_normal.jpg',
  },
  female_bottom_white_baggy_jeans: {
    mesh: 'clothes/female_bottom_baggy_jeans.glb',
    base: 'clothes/female_bottom_white_baggy_jeans_base.jpg',
    normal: 'clothes/female_bottom_baggy_jeans_normal.jpg',
  },
  male_shoes_chunky_sneakers: {
    mesh: 'clothes/male_shoes_chunky_sneakers.glb',
    base: 'clothes/male_shoes_chunky_sneakers_base.jpg',
    normal: 'clothes/male_shoes_chunky_sneakers_normal.jpg',
  },
  male_shoes_black_chunky_sneakers: {
    mesh: 'clothes/male_shoes_chunky_sneakers.glb',
    base: 'clothes/male_shoes_black_chunky_sneakers_base.jpg',
    normal: 'clothes/male_shoes_chunky_sneakers_normal.jpg',
  },
  female_shoes_chunky_sneakers: {
    mesh: 'clothes/female_shoes_chunky_sneakers.glb',
    base: 'clothes/female_shoes_chunky_sneakers_base.jpg',
    normal: 'clothes/female_shoes_chunky_sneakers_normal.jpg',
  },
  female_shoes_pink_chunky_sneakers: {
    mesh: 'clothes/female_shoes_chunky_sneakers.glb',
    base: 'clothes/female_shoes_pink_chunky_sneakers_base.jpg',
    normal: 'clothes/female_shoes_chunky_sneakers_normal.jpg',
  },
  male_top_white_shirt: {
    mesh: 'clothes/male_top_blue_shirt.glb',
    base: 'clothes/male_top_white_shirt_base.jpg',
    normal: 'clothes/male_top_blue_shirt_normal.jpg',
  },
  male_top_check_shirt: {
    mesh: 'clothes/male_top_blue_shirt.glb',
    base: 'clothes/male_top_check_shirt_base.jpg',
    normal: 'clothes/male_top_blue_shirt_normal.jpg',
  },
  male_top_black_shirt: {
    mesh: 'clothes/male_top_blue_shirt.glb',
    base: 'clothes/male_top_black_shirt_base.jpg',
    normal: 'clothes/male_top_blue_shirt_normal.jpg',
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

/** One head: its skinned mesh, the picture of its face from the front, and which parts of that picture are eyes, brows and mouth. */
export interface HeadFiles {
  mesh: number;
  face: number;
  mask: number;
}

/** The bundled heads (`tools/avatars/heads/`): the two the bodies were made with, under the name of the sex, and the face models. */
export const HEAD_FILES: Readonly<Record<Sex | FaceId, HeadFiles>> = {
  male: {
    mesh: require('../../../../../assets/avatars/heads/male.glb'),
    face: require('../../../../../assets/avatars/faces/male_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_mask.png'),
  },
  female: {
    mesh: require('../../../../../assets/avatars/heads/female.glb'),
    face: require('../../../../../assets/avatars/faces/female_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_mask.png'),
  },
  male_soft: {
    mesh: require('../../../../../assets/avatars/heads/male_soft.glb'),
    face: require('../../../../../assets/avatars/faces/male_soft_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_soft_mask.png'),
  },
  male_sharp: {
    mesh: require('../../../../../assets/avatars/heads/male_sharp.glb'),
    face: require('../../../../../assets/avatars/faces/male_sharp_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_sharp_mask.png'),
  },
  male_stubble: {
    mesh: require('../../../../../assets/avatars/heads/male_stubble.glb'),
    face: require('../../../../../assets/avatars/faces/male_stubble_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_stubble_mask.png'),
  },
  male_slim: {
    mesh: require('../../../../../assets/avatars/heads/male_slim.glb'),
    face: require('../../../../../assets/avatars/faces/male_slim_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_slim_mask.png'),
  },
  female_mature: {
    mesh: require('../../../../../assets/avatars/heads/female_mature.glb'),
    face: require('../../../../../assets/avatars/faces/female_mature_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_mature_mask.png'),
  },
  female_sweet: {
    mesh: require('../../../../../assets/avatars/heads/female_sweet.glb'),
    face: require('../../../../../assets/avatars/faces/female_sweet_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_sweet_mask.png'),
  },
  female_fierce: {
    mesh: require('../../../../../assets/avatars/heads/female_fierce.glb'),
    face: require('../../../../../assets/avatars/faces/female_fierce_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_fierce_mask.png'),
  },
  female_round: {
    mesh: require('../../../../../assets/avatars/heads/female_round.glb'),
    face: require('../../../../../assets/avatars/faces/female_round_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_round_mask.png'),
  },
};
