import type { ClothId, FaceId, Sex, WingId } from '../engine/types';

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

/** The files of one garment: the skinned mesh and its pictures; `alpha` only where parts of it are cut out by a picture (hair cards). */
export interface ClothFiles {
  mesh: number;
  base: number;
  normal: number;
  alpha?: number;
}

/** The bundled garments (`assets/avatars/clothes/`, built by `tools/avatars/fit_garment.py`, the garment studio or `tools/free-clothes/`). */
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
  female_top_pink_tee: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_pink_tee.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_pink_tee_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_pink_tee_normal.jpg'),
  },
  female_top_striped_shirt: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_striped_shirt.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_striped_shirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_striped_shirt_normal.jpg'),
  },
  female_top_camel_blazer: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_camel_blazer.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_camel_blazer_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_camel_blazer_normal.jpg'),
  },
  female_top_patterned_cardigan: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_patterned_cardigan.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_patterned_cardigan_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_patterned_cardigan_normal.jpg'),
  },
  female_top_cream_sweater: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_cream_sweater.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_cream_sweater_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_cream_sweater_normal.jpg'),
  },
  female_top_burgundy_cable_knit: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_burgundy_cable_knit.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_burgundy_cable_knit_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_burgundy_cable_knit_normal.jpg'),
  },
  female_top_grey_turtleneck: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_grey_turtleneck.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_grey_turtleneck_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_grey_turtleneck_normal.jpg'),
  },
  female_top_lilac_hoodie: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_lilac_hoodie.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_lilac_hoodie_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_lilac_hoodie_normal.jpg'),
  },
  female_top_white_blouse: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_white_blouse.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_white_blouse_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_white_blouse_normal.jpg'),
  },
  female_top_black_crop_tee: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_black_crop_tee.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_black_crop_tee_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_black_crop_tee_normal.jpg'),
  },
  female_bottom_blue_skinny_jeans: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_blue_skinny_jeans.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_blue_skinny_jeans_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_blue_skinny_jeans_normal.jpg'),
  },
  female_bottom_denim_shorts: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_denim_shorts.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_denim_shorts_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_denim_shorts_normal.jpg'),
  },
  female_bottom_black_leggings: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_black_leggings.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_black_leggings_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_black_leggings_normal.jpg'),
  },
  female_bottom_khaki_cargo: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_khaki_cargo.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_khaki_cargo_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_khaki_cargo_normal.jpg'),
  },
  female_bottom_cream_trousers: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_cream_trousers.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_cream_trousers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_cream_trousers_normal.jpg'),
  },
  female_bottom_embroidered_jeans: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_embroidered_jeans.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_embroidered_jeans_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_embroidered_jeans_normal.jpg'),
  },
  female_bottom_plaid_skirt: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_plaid_skirt.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_plaid_skirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_plaid_skirt_normal.jpg'),
  },
  female_bottom_denim_skirt: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_denim_skirt.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_denim_skirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_denim_skirt_normal.jpg'),
  },
  female_bottom_black_pencil_skirt: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_black_pencil_skirt.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_black_pencil_skirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_black_pencil_skirt_normal.jpg'),
  },
  female_bottom_polka_dot_skirt: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_polka_dot_skirt.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_polka_dot_skirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_polka_dot_skirt_normal.jpg'),
  },
  female_shoes_white_sneakers: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_white_sneakers.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_white_sneakers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_white_sneakers_normal.jpg'),
  },
  female_shoes_black_runners: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_black_runners.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_black_runners_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_black_runners_normal.jpg'),
  },
  female_shoes_slip_ons: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_slip_ons.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_slip_ons_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_slip_ons_normal.jpg'),
  },
  female_shoes_purple_high_tops: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_purple_high_tops.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_purple_high_tops_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_purple_high_tops_normal.jpg'),
  },
  female_shoes_black_ballet_flats: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_black_ballet_flats.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_black_ballet_flats_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_black_ballet_flats_normal.jpg'),
  },
  female_shoes_red_bow_flats: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_red_bow_flats.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_red_bow_flats_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_red_bow_flats_normal.jpg'),
  },
  female_shoes_mary_janes: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_mary_janes.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_mary_janes_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_mary_janes_normal.jpg'),
  },
  female_shoes_brown_monk_straps: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_brown_monk_straps.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_brown_monk_straps_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_brown_monk_straps_normal.jpg'),
  },
  female_shoes_cream_ankle_boots: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_cream_ankle_boots.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_cream_ankle_boots_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_cream_ankle_boots_normal.jpg'),
  },
  female_shoes_brown_boots: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_brown_boots.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_brown_boots_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_brown_boots_normal.jpg'),
  },
  female_hair_long_brown: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_long_brown.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_long_brown_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_long_brown_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_long_brown_alpha.png'),
  },
  female_hair_ponytail: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_ponytail.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_ponytail_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_ponytail_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_ponytail_alpha.png'),
  },
  female_hair_side_braid: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_side_braid.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_side_braid_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_side_braid_normal.jpg'),
  },
  female_hair_auburn_bob_bangs: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_auburn_bob_bangs.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_auburn_bob_bangs_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_auburn_bob_bangs_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_auburn_bob_bangs_alpha.png'),
  },
  female_hair_blonde_bob: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_blonde_bob.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_blonde_bob_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_blonde_bob_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_blonde_bob_alpha.png'),
  },
  female_hair_braided_updo: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_braided_updo.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_braided_updo_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_braided_updo_normal.jpg'),
  },
  female_hair_rose_long: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_rose_long.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_rose_long_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_rose_long_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_rose_long_alpha.png'),
  },
  female_hair_wavy_ombre: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_wavy_ombre.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_wavy_ombre_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_wavy_ombre_normal.jpg'),
  },
  female_hair_lilac_bangs: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_lilac_bangs.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_lilac_bangs_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_lilac_bangs_normal.jpg'),
  },
  female_hair_messy_updo: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_messy_updo.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_messy_updo_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_messy_updo_normal.jpg'),
  },
  male_top_white_tee: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_white_tee.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_white_tee_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_white_tee_normal.jpg'),
  },
  male_top_striped_shirt: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_striped_shirt.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_striped_shirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_striped_shirt_normal.jpg'),
  },
  male_top_utility_jacket: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_utility_jacket.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_utility_jacket_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_utility_jacket_normal.jpg'),
  },
  male_top_blue_shirt: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_blue_shirt.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_blue_shirt_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_blue_shirt_normal.jpg'),
  },
  male_top_navy_blazer: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_navy_blazer.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_navy_blazer_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_navy_blazer_normal.jpg'),
  },
  male_top_dinner_jacket: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_dinner_jacket.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_dinner_jacket_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_dinner_jacket_normal.jpg'),
  },
  male_top_navy_polo: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_navy_polo.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_navy_polo_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_navy_polo_normal.jpg'),
  },
  male_top_grey_hoodie: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_grey_hoodie.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_grey_hoodie_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_grey_hoodie_normal.jpg'),
  },
  male_top_charcoal_sweater: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_charcoal_sweater.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_charcoal_sweater_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_charcoal_sweater_normal.jpg'),
  },
  male_top_green_cable_knit: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_green_cable_knit.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_green_cable_knit_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_green_cable_knit_normal.jpg'),
  },
  male_bottom_blue_jeans: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_blue_jeans.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_blue_jeans_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_blue_jeans_normal.jpg'),
  },
  male_bottom_belted_jeans: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_belted_jeans.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_belted_jeans_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_belted_jeans_normal.jpg'),
  },
  male_bottom_navy_trousers: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_navy_trousers.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_navy_trousers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_navy_trousers_normal.jpg'),
  },
  male_bottom_khaki_cargo: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_khaki_cargo.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_khaki_cargo_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_khaki_cargo_normal.jpg'),
  },
  male_bottom_grey_wool_trousers: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_grey_wool_trousers.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_grey_wool_trousers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_grey_wool_trousers_normal.jpg'),
  },
  male_bottom_washed_jeans: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_washed_jeans.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_washed_jeans_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_washed_jeans_normal.jpg'),
  },
  male_bottom_beige_chinos: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_beige_chinos.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_beige_chinos_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_beige_chinos_normal.jpg'),
  },
  male_bottom_black_jeans: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_black_jeans.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_black_jeans_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_black_jeans_normal.jpg'),
  },
  male_bottom_khaki_shorts: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_khaki_shorts.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_khaki_shorts_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_khaki_shorts_normal.jpg'),
  },
  male_bottom_navy_shorts: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_navy_shorts.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_navy_shorts_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_navy_shorts_normal.jpg'),
  },
  male_shoes_white_sneakers: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_white_sneakers.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_white_sneakers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_white_sneakers_normal.jpg'),
  },
  male_shoes_black_runners: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_black_runners.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_black_runners_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_black_runners_normal.jpg'),
  },
  male_shoes_high_tops: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_high_tops.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_high_tops_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_high_tops_normal.jpg'),
  },
  male_shoes_slip_ons: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_slip_ons.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_slip_ons_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_slip_ons_normal.jpg'),
  },
  male_shoes_trail_shoes: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_trail_shoes.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_trail_shoes_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_trail_shoes_normal.jpg'),
  },
  male_shoes_brown_leather_shoes: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_brown_leather_shoes.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_brown_leather_shoes_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_brown_leather_shoes_normal.jpg'),
  },
  male_shoes_black_oxfords: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_black_oxfords.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_black_oxfords_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_black_oxfords_normal.jpg'),
  },
  male_shoes_monk_straps: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_monk_straps.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_monk_straps_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_monk_straps_normal.jpg'),
  },
  male_shoes_chelsea_boots: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_chelsea_boots.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_chelsea_boots_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_chelsea_boots_normal.jpg'),
  },
  male_shoes_brown_boots: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_brown_boots.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_brown_boots_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_brown_boots_normal.jpg'),
  },
  male_hair_black_crop: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_black_crop.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_black_crop_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_black_crop_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_black_crop_alpha.png'),
  },
  male_hair_brown_short: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_brown_short.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_brown_short_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_brown_short_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_brown_short_alpha.png'),
  },
  male_hair_side_fringe: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_side_fringe.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_side_fringe_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_side_fringe_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_side_fringe_alpha.png'),
  },
  male_hair_swept_back: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_swept_back.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_swept_back_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_swept_back_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_swept_back_alpha.png'),
  },
  male_hair_choppy: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_choppy.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_choppy_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_choppy_normal.jpg'),
  },
  male_hair_layered: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_layered.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_layered_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_layered_normal.jpg'),
  },
  male_hair_quiff: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_quiff.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_quiff_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_quiff_normal.jpg'),
  },
  male_hair_spiky: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_spiky.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_spiky_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_spiky_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_spiky_alpha.png'),
  },
  male_hair_afro: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_afro.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_afro_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_afro_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_afro_alpha.png'),
  },
  male_hair_slicked: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_slicked.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_slicked_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_slicked_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_slicked_alpha.png'),
  },
  male_top_knight: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_knight.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_knight_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_knight_normal.jpg'),
  },
  male_top_black_knight: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_black_knight.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_black_knight_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_black_knight_normal.jpg'),
  },
  male_hair_knight_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_knight_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_knight_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_knight_helmet_normal.jpg'),
  },
  male_top_spartan: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_spartan.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_spartan_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_spartan_normal.jpg'),
  },
  male_hair_spartan_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_spartan_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_spartan_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_spartan_helmet_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_spartan_helmet_alpha.png'),
  },
  male_top_ninja: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_ninja.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_ninja_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_ninja_normal.jpg'),
  },
  male_shoes_war_sandals: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_war_sandals.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_war_sandals_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_war_sandals_normal.jpg'),
  },
  female_top_knight: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_knight.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_knight_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_knight_normal.jpg'),
  },
  female_top_black_knight: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_black_knight.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_black_knight_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_black_knight_normal.jpg'),
  },
  female_hair_knight_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_knight_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_knight_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_knight_helmet_normal.jpg'),
  },
  female_top_spartan: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_spartan.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_spartan_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_spartan_normal.jpg'),
  },
  female_hair_spartan_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_spartan_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_spartan_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_spartan_helmet_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_spartan_helmet_alpha.png'),
  },
  female_top_ninja: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_ninja.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_ninja_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_ninja_normal.jpg'),
  },
  female_shoes_war_sandals: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_war_sandals.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_war_sandals_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_war_sandals_normal.jpg'),
  },
  male_hair_dark_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_dark_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_dark_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_dark_helmet_normal.jpg'),
  },
  female_hair_dragon_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_dragon_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_dragon_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_dragon_helmet_normal.jpg'),
  },
  male_top_king: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_king.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_king_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_king_normal.jpg'),
  },
  male_hair_king_crown: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_king_crown.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_king_crown_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_king_crown_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_king_crown_alpha.png'),
  },
  male_top_royal_guard: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_royal_guard.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_royal_guard_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_royal_guard_normal.jpg'),
  },
  male_hair_chainmail_hood: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_chainmail_hood.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_chainmail_hood_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_chainmail_hood_normal.jpg'),
  },
  male_top_viking_tunic: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_viking_tunic.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_viking_tunic_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_viking_tunic_normal.jpg'),
  },
  male_bottom_viking_trousers: {
    mesh: require('../../../../../assets/avatars/clothes/male_bottom_viking_trousers.glb'),
    base: require('../../../../../assets/avatars/clothes/male_bottom_viking_trousers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_bottom_viking_trousers_normal.jpg'),
  },
  male_shoes_viking_boots: {
    mesh: require('../../../../../assets/avatars/clothes/male_shoes_viking_boots.glb'),
    base: require('../../../../../assets/avatars/clothes/male_shoes_viking_boots_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_shoes_viking_boots_normal.jpg'),
  },
  male_hair_viking_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_viking_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_viking_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_viking_helmet_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_viking_helmet_alpha.png'),
  },
  male_top_wizard: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_wizard.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_wizard_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_wizard_normal.jpg'),
  },
  male_hair_wizard_hat: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_wizard_hat.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_wizard_hat_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_wizard_hat_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/male_hair_wizard_hat_alpha.png'),
  },
  male_top_monk: {
    mesh: require('../../../../../assets/avatars/clothes/male_top_monk.glb'),
    base: require('../../../../../assets/avatars/clothes/male_top_monk_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_top_monk_normal.jpg'),
  },
  male_hair_monk_hood: {
    mesh: require('../../../../../assets/avatars/clothes/male_hair_monk_hood.glb'),
    base: require('../../../../../assets/avatars/clothes/male_hair_monk_hood_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/male_hair_monk_hood_normal.jpg'),
  },
  female_top_queen: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_queen.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_queen_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_queen_normal.jpg'),
  },
  female_hair_queen_crown: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_queen_crown.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_queen_crown_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_queen_crown_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_queen_crown_alpha.png'),
  },
  female_top_princess: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_princess.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_princess_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_princess_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_top_princess_alpha.png'),
  },
  female_hair_princess_braid: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_princess_braid.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_princess_braid_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_princess_braid_normal.jpg'),
  },
  female_top_viking_tunic: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_viking_tunic.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_viking_tunic_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_viking_tunic_normal.jpg'),
  },
  female_bottom_viking_trousers: {
    mesh: require('../../../../../assets/avatars/clothes/female_bottom_viking_trousers.glb'),
    base: require('../../../../../assets/avatars/clothes/female_bottom_viking_trousers_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_bottom_viking_trousers_normal.jpg'),
  },
  female_shoes_fur_boots: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_fur_boots.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_fur_boots_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_fur_boots_normal.jpg'),
  },
  female_hair_viking_helmet: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_viking_helmet.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_viking_helmet_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_viking_helmet_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_viking_helmet_alpha.png'),
  },
  female_top_witch: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_witch.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_witch_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_witch_normal.jpg'),
  },
  female_hair_witch_hat: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_witch_hat.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_witch_hat_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_witch_hat_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_witch_hat_alpha.png'),
  },
  female_top_goddess: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_goddess.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_goddess_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_goddess_normal.jpg'),
  },
  female_hair_goddess_bun: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_goddess_bun.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_goddess_bun_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_goddess_bun_normal.jpg'),
  },
  female_shoes_gold_sandals: {
    mesh: require('../../../../../assets/avatars/clothes/female_shoes_gold_sandals.glb'),
    base: require('../../../../../assets/avatars/clothes/female_shoes_gold_sandals_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_shoes_gold_sandals_normal.jpg'),
  },
  female_top_elf: {
    mesh: require('../../../../../assets/avatars/clothes/female_top_elf.glb'),
    base: require('../../../../../assets/avatars/clothes/female_top_elf_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_top_elf_normal.jpg'),
  },
  female_hair_elf_hair: {
    mesh: require('../../../../../assets/avatars/clothes/female_hair_elf_hair.glb'),
    base: require('../../../../../assets/avatars/clothes/female_hair_elf_hair_base.jpg'),
    normal: require('../../../../../assets/avatars/clothes/female_hair_elf_hair_normal.jpg'),
    alpha: require('../../../../../assets/avatars/clothes/female_hair_elf_hair_alpha.png'),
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

/** The files of one face model: the skinned front of the head, its picture (the app's front view), and its masks. */
export interface FaceModelFiles {
  mesh: number;
  face: number;
  mask: number;
  /** Its bare skin, only where it differs from the body's own (stubble, blush). */
  skin?: number;
}

/** The bundled face models (`assets/avatars/faces/`, built by `tools/avatars/faces/`). */
export const FACE_FILES: Readonly<Record<FaceId, FaceModelFiles>> = {
  male_soft: {
    mesh: require('../../../../../assets/avatars/faces/male_soft.glb'),
    face: require('../../../../../assets/avatars/faces/male_soft_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_soft_mask.png'),
  },
  male_sharp: {
    mesh: require('../../../../../assets/avatars/faces/male_sharp.glb'),
    face: require('../../../../../assets/avatars/faces/male_sharp_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_sharp_mask.png'),
  },
  male_stubble: {
    mesh: require('../../../../../assets/avatars/faces/male_stubble.glb'),
    face: require('../../../../../assets/avatars/faces/male_stubble_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_stubble_mask.png'),
    skin: require('../../../../../assets/avatars/faces/male_stubble_skin.jpg'),
  },
  male_slim: {
    mesh: require('../../../../../assets/avatars/faces/male_slim.glb'),
    face: require('../../../../../assets/avatars/faces/male_slim_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/male_slim_mask.png'),
  },
  female_mature: {
    mesh: require('../../../../../assets/avatars/faces/female_mature.glb'),
    face: require('../../../../../assets/avatars/faces/female_mature_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_mature_mask.png'),
  },
  female_sweet: {
    mesh: require('../../../../../assets/avatars/faces/female_sweet.glb'),
    face: require('../../../../../assets/avatars/faces/female_sweet_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_sweet_mask.png'),
    skin: require('../../../../../assets/avatars/faces/female_sweet_skin.jpg'),
  },
  female_fierce: {
    mesh: require('../../../../../assets/avatars/faces/female_fierce.glb'),
    face: require('../../../../../assets/avatars/faces/female_fierce_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_fierce_mask.png'),
  },
  female_round: {
    mesh: require('../../../../../assets/avatars/faces/female_round.glb'),
    face: require('../../../../../assets/avatars/faces/female_round_face.jpg'),
    mask: require('../../../../../assets/avatars/faces/female_round_mask.png'),
  },
};
