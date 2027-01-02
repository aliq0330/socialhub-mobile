/**
 * The clothes of the avatars (pure). A garment is a skinned mesh made for one body's 52-joint skeleton (`assets/avatars/clothes/`,
 * built by `tools/avatars/fit_garment.py` the garment studio, `tools/garment-studio/`, or `tools/free-clothes/`); it plays every clip of the body it was
 * fitted to. A garment belongs to one slot (top, bottom, shoes, hair) of one body; an avatar wears at most one per slot. A one-piece garment (a robe, a
 * suit of armour, a hooded suit) sits in the top slot and names the other slots it `covers`: nothing is worn on those with it.
 */
import type { HairColorId } from './hairColor.ts';
import { CLOTH_IDS, CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot, type Sex } from './types.ts';

export type { ClothSlot } from './types.ts';

export interface ClothDef {
  id: ClothId;
  slot: ClothSlot;
  /** The body it was fitted to. */
  sex: Sex;
  /** The other slots a one-piece garment stands in for (a robe: bottom; plate armour: bottom and shoes). Nothing is worn there with it. */
  covers?: readonly ClothSlot[];
  /** The same garment in another colour (`tools/free-clothes/dye.py`, `boutique.py`): only the colour picture is its own, mesh and folds are this one's. */
  dyeOf?: ClothId;
  /** Hair that takes a colour (`tools/avatars/hair/`): the one its card shows. */
  hairColor?: HairColorId;
  /** A crown, hat or helmet worn over hair that takes a colour (`tools/avatars/hair/headgear.py`): the one its card shows. */
  underHair?: HairColorId;
}

export const CLOTHES: readonly ClothDef[] = [
  { id: 'female_top_navy_puffer_coat', slot: 'top', sex: 'female' },
  { id: 'female_top_beige_knit', slot: 'top', sex: 'female', dyeOf: 'female_top_cream_sweater' },
  { id: 'male_sweater_taupe_knit', slot: 'top', sex: 'male', dyeOf: 'male_top_sage_sweatshirt' },
  { id: 'female_top_pink_tee', slot: 'top', sex: 'female' },
  { id: 'female_top_green_tee', slot: 'top', sex: 'female', dyeOf: 'female_top_pink_tee' },
  { id: 'female_top_yellow_tee', slot: 'top', sex: 'female', dyeOf: 'female_top_pink_tee' },
  { id: 'female_top_grey_tee', slot: 'top', sex: 'female', dyeOf: 'female_top_pink_tee' },
  { id: 'female_top_burgundy_tee', slot: 'top', sex: 'female', dyeOf: 'female_top_pink_tee' },
  { id: 'female_top_striped_shirt', slot: 'top', sex: 'female' },
  { id: 'female_top_camel_blazer', slot: 'top', sex: 'female' },
  { id: 'female_top_patterned_cardigan', slot: 'top', sex: 'female' },
  { id: 'female_top_cream_sweater', slot: 'top', sex: 'female' },
  { id: 'female_top_burgundy_cable_knit', slot: 'top', sex: 'female', dyeOf: 'female_top_cream_sweater' },
  { id: 'female_top_grey_turtleneck', slot: 'top', sex: 'female' },
  { id: 'female_top_lilac_hoodie', slot: 'top', sex: 'female' },
  { id: 'female_top_white_blouse', slot: 'top', sex: 'female' },
  { id: 'female_top_black_crop_tee', slot: 'top', sex: 'female' },
  { id: 'female_bottom_blue_skinny_jeans', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_denim_shorts', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_black_leggings', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_khaki_cargo', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_cream_trousers', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_embroidered_jeans', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_plaid_skirt', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_denim_skirt', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_black_pencil_skirt', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_polka_dot_skirt', slot: 'bottom', sex: 'female' },
  { id: 'female_shoes_white_sneakers', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_black_runners', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_slip_ons', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_purple_high_tops', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_black_ballet_flats', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_red_bow_flats', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_mary_janes', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_brown_monk_straps', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_cream_ankle_boots', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_brown_boots', slot: 'shoes', sex: 'female' },
  { id: 'female_hair_long_brown', slot: 'hair', sex: 'female', hairColor: 'brown' },
  { id: 'female_hair_ponytail', slot: 'hair', sex: 'female', hairColor: 'espresso' },
  { id: 'female_hair_side_braid', slot: 'hair', sex: 'female', hairColor: 'chestnut' },
  { id: 'female_hair_auburn_bob_bangs', slot: 'hair', sex: 'female', hairColor: 'copper' },
  { id: 'female_hair_blonde_bob', slot: 'hair', sex: 'female', hairColor: 'blonde' },
  { id: 'female_hair_braided_updo', slot: 'hair', sex: 'female', hairColor: 'honey' },
  { id: 'female_hair_rose_long', slot: 'hair', sex: 'female', hairColor: 'rose' },
  { id: 'female_hair_wavy_ombre', slot: 'hair', sex: 'female', hairColor: 'ombre' },
  { id: 'female_hair_lilac_bangs', slot: 'hair', sex: 'female', hairColor: 'lilac' },
  { id: 'female_hair_messy_updo', slot: 'hair', sex: 'female', hairColor: 'caramel' },
  { id: 'female_hair_pixie', slot: 'hair', sex: 'female', hairColor: 'chestnut' },
  { id: 'female_hair_half_bun', slot: 'hair', sex: 'female', hairColor: 'black' },
  { id: 'female_hair_low_bun', slot: 'hair', sex: 'female', hairColor: 'espresso' },
  { id: 'female_hair_curly_ponytail', slot: 'hair', sex: 'female', hairColor: 'caramel' },
  { id: 'female_hair_long_layers', slot: 'hair', sex: 'female', hairColor: 'black' },
  { id: 'female_hair_half_up', slot: 'hair', sex: 'female', hairColor: 'brown' },
  { id: 'male_top_white_tee', slot: 'top', sex: 'male' },
  { id: 'male_top_green_tee', slot: 'top', sex: 'male', dyeOf: 'male_top_white_tee' },
  { id: 'male_top_yellow_tee', slot: 'top', sex: 'male', dyeOf: 'male_top_white_tee' },
  { id: 'male_top_grey_tee', slot: 'top', sex: 'male', dyeOf: 'male_top_white_tee' },
  { id: 'male_top_burgundy_tee', slot: 'top', sex: 'male', dyeOf: 'male_top_white_tee' },
  { id: 'male_top_striped_shirt', slot: 'top', sex: 'male' },
  { id: 'male_top_utility_jacket', slot: 'top', sex: 'male' },
  { id: 'male_top_blue_shirt', slot: 'top', sex: 'male' },
  { id: 'male_top_navy_blazer', slot: 'top', sex: 'male', dyeOf: 'male_top_groom_suit' },
  { id: 'male_top_dinner_jacket', slot: 'top', sex: 'male', dyeOf: 'male_top_groom_suit' },
  { id: 'male_top_navy_polo', slot: 'top', sex: 'male' },
  { id: 'male_top_grey_hoodie', slot: 'top', sex: 'male' },
  { id: 'male_top_charcoal_sweater', slot: 'top', sex: 'male', dyeOf: 'male_top_sage_sweatshirt' },
  { id: 'male_top_green_cable_knit', slot: 'top', sex: 'male', dyeOf: 'male_top_sage_sweatshirt' },
  { id: 'male_bottom_blue_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_belted_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_navy_trousers', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_khaki_cargo', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_grey_wool_trousers', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_washed_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_beige_chinos', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_black_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_khaki_shorts', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_navy_shorts', slot: 'bottom', sex: 'male', dyeOf: 'male_bottom_khaki_shorts' },
  { id: 'male_shoes_white_sneakers', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_black_runners', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_high_tops', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_slip_ons', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_trail_shoes', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_brown_leather_shoes', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_black_oxfords', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_monk_straps', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_chelsea_boots', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_brown_boots', slot: 'shoes', sex: 'male' },
  { id: 'male_hair_black_crop', slot: 'hair', sex: 'male', hairColor: 'black' },
  { id: 'male_hair_brown_short', slot: 'hair', sex: 'male', hairColor: 'brown' },
  { id: 'male_hair_side_fringe', slot: 'hair', sex: 'male', hairColor: 'espresso' },
  { id: 'male_hair_swept_back', slot: 'hair', sex: 'male', hairColor: 'espresso' },
  { id: 'male_hair_choppy', slot: 'hair', sex: 'male', hairColor: 'black' },
  { id: 'male_hair_layered', slot: 'hair', sex: 'male', hairColor: 'chestnut' },
  { id: 'male_hair_quiff', slot: 'hair', sex: 'male', hairColor: 'brown' },
  { id: 'male_hair_spiky', slot: 'hair', sex: 'male', hairColor: 'caramel' },
  { id: 'male_hair_afro', slot: 'hair', sex: 'male', hairColor: 'black' },
  { id: 'male_hair_slicked', slot: 'hair', sex: 'male', hairColor: 'espresso' },
  { id: 'male_hair_curtains', slot: 'hair', sex: 'male', hairColor: 'brown' },
  { id: 'male_hair_messy_curls', slot: 'hair', sex: 'male', hairColor: 'chestnut' },
  { id: 'male_hair_long_waves', slot: 'hair', sex: 'male', hairColor: 'brown' },
  { id: 'male_hair_half_up', slot: 'hair', sex: 'male', hairColor: 'espresso' },
  { id: 'male_hair_bun', slot: 'hair', sex: 'male', hairColor: 'black' },
  { id: 'male_top_knight', slot: 'top', sex: 'male', covers: ['bottom', 'shoes'] },
  { id: 'male_top_black_knight', slot: 'top', sex: 'male', covers: ['bottom', 'shoes'] },
  { id: 'male_hair_knight_helmet', slot: 'hair', sex: 'male' },
  { id: 'male_top_spartan', slot: 'top', sex: 'male', covers: ['bottom'] },
  { id: 'male_hair_spartan_helmet', slot: 'hair', sex: 'male' },
  { id: 'male_top_ninja', slot: 'top', sex: 'male', covers: ['bottom', 'shoes', 'hair'] },
  { id: 'male_shoes_war_sandals', slot: 'shoes', sex: 'male' },
  { id: 'female_top_knight', slot: 'top', sex: 'female', covers: ['bottom', 'shoes'] },
  { id: 'female_top_black_knight', slot: 'top', sex: 'female', covers: ['bottom', 'shoes'] },
  { id: 'female_hair_knight_helmet', slot: 'hair', sex: 'female' },
  { id: 'female_top_spartan', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_hair_spartan_helmet', slot: 'hair', sex: 'female' },
  { id: 'female_top_ninja', slot: 'top', sex: 'female', covers: ['bottom', 'shoes', 'hair'] },
  { id: 'female_shoes_war_sandals', slot: 'shoes', sex: 'female' },
  { id: 'male_hair_dark_helmet', slot: 'hair', sex: 'male' },
  { id: 'female_hair_dragon_helmet', slot: 'hair', sex: 'female' },
  { id: 'male_top_king', slot: 'top', sex: 'male', covers: ['bottom'] },
  { id: 'male_hair_king_crown', slot: 'hair', sex: 'male', underHair: 'espresso' },
  { id: 'male_top_royal_guard', slot: 'top', sex: 'male', covers: ['bottom', 'shoes'] },
  { id: 'male_hair_chainmail_hood', slot: 'hair', sex: 'male' },
  { id: 'male_top_viking_tunic', slot: 'top', sex: 'male' },
  { id: 'male_bottom_viking_trousers', slot: 'bottom', sex: 'male' },
  { id: 'male_shoes_viking_boots', slot: 'shoes', sex: 'male' },
  { id: 'male_hair_viking_helmet', slot: 'hair', sex: 'male', underHair: 'copper' },
  { id: 'male_top_wizard', slot: 'top', sex: 'male', covers: ['bottom'] },
  { id: 'male_hair_wizard_hat', slot: 'hair', sex: 'male', underHair: 'silver' },
  { id: 'male_top_monk', slot: 'top', sex: 'male', covers: ['bottom'] },
  { id: 'male_hair_monk_hood', slot: 'hair', sex: 'male' },
  { id: 'female_top_queen', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_hair_queen_crown', slot: 'hair', sex: 'female', underHair: 'chestnut' },
  { id: 'female_top_princess', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_hair_princess_braid', slot: 'hair', sex: 'female', underHair: 'honey' },
  { id: 'female_top_viking_tunic', slot: 'top', sex: 'female' },
  { id: 'female_bottom_viking_trousers', slot: 'bottom', sex: 'female' },
  { id: 'female_shoes_fur_boots', slot: 'shoes', sex: 'female' },
  { id: 'female_hair_viking_helmet', slot: 'hair', sex: 'female', underHair: 'blonde' },
  { id: 'female_top_witch', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_hair_witch_hat', slot: 'hair', sex: 'female', underHair: 'lilac' },
  { id: 'female_top_goddess', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_hair_goddess_bun', slot: 'hair', sex: 'female', underHair: 'espresso' },
  { id: 'female_shoes_gold_sandals', slot: 'shoes', sex: 'female' },
  { id: 'female_top_elf', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_hair_elf_hair', slot: 'hair', sex: 'female', underHair: 'platinum' },
  { id: 'male_top_black_tee', slot: 'top', sex: 'male', dyeOf: 'male_top_white_tee' },
  { id: 'male_top_catpa_tee', slot: 'top', sex: 'male', dyeOf: 'male_top_white_tee' },
  { id: 'male_top_varsity_jacket', slot: 'top', sex: 'male' },
  { id: 'male_top_burgundy_varsity_jacket', slot: 'top', sex: 'male', dyeOf: 'male_top_varsity_jacket' },
  { id: 'male_top_black_hoodie', slot: 'top', sex: 'male', dyeOf: 'male_top_grey_hoodie' },
  { id: 'male_top_cream_hoodie', slot: 'top', sex: 'male', dyeOf: 'male_top_grey_hoodie' },
  { id: 'male_top_sage_sweatshirt', slot: 'top', sex: 'male' },
  { id: 'male_top_navy_sweatshirt', slot: 'top', sex: 'male', dyeOf: 'male_top_sage_sweatshirt' },
  { id: 'male_bottom_baggy_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_black_baggy_jeans', slot: 'bottom', sex: 'male', dyeOf: 'male_bottom_baggy_jeans' },
  { id: 'male_bottom_black_cargo', slot: 'bottom', sex: 'male', dyeOf: 'male_bottom_khaki_cargo' },
  { id: 'male_bottom_grey_joggers', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_black_track_pants', slot: 'bottom', sex: 'male', dyeOf: 'male_bottom_grey_joggers' },
  { id: 'female_top_white_tee', slot: 'top', sex: 'female', dyeOf: 'female_top_pink_tee' },
  { id: 'female_top_catpa_tee', slot: 'top', sex: 'female', dyeOf: 'female_top_pink_tee' },
  { id: 'female_top_white_blazer', slot: 'top', sex: 'female', dyeOf: 'female_top_camel_blazer' },
  { id: 'female_top_leather_jacket', slot: 'top', sex: 'female' },
  { id: 'female_top_red_leather_jacket', slot: 'top', sex: 'female', dyeOf: 'female_top_leather_jacket' },
  { id: 'female_top_cream_hoodie', slot: 'top', sex: 'female', dyeOf: 'female_top_lilac_hoodie' },
  { id: 'female_top_black_hoodie', slot: 'top', sex: 'female', dyeOf: 'female_top_lilac_hoodie' },
  { id: 'female_top_pink_sweater', slot: 'top', sex: 'female', dyeOf: 'female_top_cream_sweater' },
  { id: 'female_top_fitted_crop', slot: 'top', sex: 'female' },
  { id: 'female_top_white_fitted_crop', slot: 'top', sex: 'female', dyeOf: 'female_top_fitted_crop' },
  { id: 'female_bottom_black_wide_trousers', slot: 'bottom', sex: 'female', dyeOf: 'female_bottom_cream_trousers' },
  { id: 'female_bottom_black_cargo', slot: 'bottom', sex: 'female', dyeOf: 'female_bottom_khaki_cargo' },
  { id: 'female_bottom_sky_plaid_skirt', slot: 'bottom', sex: 'female' },
  { id: 'female_top_varsity_jacket', slot: 'top', sex: 'female' },
  { id: 'female_top_pink_varsity_jacket', slot: 'top', sex: 'female', dyeOf: 'female_top_varsity_jacket' },
  { id: 'female_top_floral_dress', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_bottom_baggy_jeans', slot: 'bottom', sex: 'female' },
  { id: 'female_bottom_white_baggy_jeans', slot: 'bottom', sex: 'female', dyeOf: 'female_bottom_baggy_jeans' },
  { id: 'male_shoes_chunky_sneakers', slot: 'shoes', sex: 'male' },
  { id: 'male_shoes_black_chunky_sneakers', slot: 'shoes', sex: 'male', dyeOf: 'male_shoes_chunky_sneakers' },
  { id: 'female_shoes_chunky_sneakers', slot: 'shoes', sex: 'female' },
  { id: 'female_shoes_pink_chunky_sneakers', slot: 'shoes', sex: 'female', dyeOf: 'female_shoes_chunky_sneakers' },
  { id: 'male_top_white_shirt', slot: 'top', sex: 'male', dyeOf: 'male_top_blue_shirt' },
  { id: 'male_top_check_shirt', slot: 'top', sex: 'male', dyeOf: 'male_top_blue_shirt' },
  { id: 'male_top_black_shirt', slot: 'top', sex: 'male', dyeOf: 'male_top_blue_shirt' },
  // the boutique: known garments in new cloth, for coins (engine/boutique.ts)
  { id: 'female_top_bridal_gown', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_top_pearl_gown', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_top_champagne_gown', slot: 'top', sex: 'female', covers: ['bottom'] },
  { id: 'female_top_rose_gown', slot: 'top', sex: 'female', covers: ['bottom'], dyeOf: 'female_top_bridal_gown' },
  { id: 'female_top_emerald_gown', slot: 'top', sex: 'female', covers: ['bottom'], dyeOf: 'female_top_champagne_gown' },
  { id: 'female_top_midnight_gown', slot: 'top', sex: 'female', covers: ['bottom'], dyeOf: 'female_top_pearl_gown' },
  { id: 'female_top_black_blazer', slot: 'top', sex: 'female', dyeOf: 'female_top_camel_blazer' },
  { id: 'female_shoes_bridal_flats', slot: 'shoes', sex: 'female', dyeOf: 'female_shoes_black_ballet_flats' },
  { id: 'male_top_black_tuxedo', slot: 'top', sex: 'male', dyeOf: 'male_top_groom_suit' },
  { id: 'male_top_wine_tuxedo', slot: 'top', sex: 'male', dyeOf: 'male_top_groom_suit' },
  { id: 'male_top_groom_suit', slot: 'top', sex: 'male' },
  { id: 'male_top_emerald_tuxedo', slot: 'top', sex: 'male', dyeOf: 'male_top_groom_suit' },
  { id: 'male_bottom_black_dress_trousers', slot: 'bottom', sex: 'male', dyeOf: 'male_bottom_navy_trousers' },
  { id: 'male_shoes_white_oxfords', slot: 'shoes', sex: 'male', dyeOf: 'male_shoes_black_oxfords' },
];

export function isClothId(v: unknown): v is ClothId {
  return typeof v === 'string' && (CLOTH_IDS as readonly string[]).includes(v);
}

/** The garments of one slot that fit this body. */
export function clothesFor(sex: Sex, slot: ClothSlot = 'top'): readonly ClothDef[] {
  return CLOTHES.filter((c) => c.sex === sex && c.slot === slot);
}

type Worn = Partial<Record<ClothSlot, ClothId | undefined>>;

/** The slots a garment stands in for besides its own. */
export function coveredBy(id: ClothId | undefined): readonly ClothSlot[] {
  return (id && CLOTHES.find((c) => c.id === id)?.covers) || [];
}

/** Leaves out what a one-piece garment stands in for (a stored look may still name both). */
export function withoutCovered<T extends Worn>(config: T): T {
  const covered = CLOTH_SLOTS.flatMap((slot) => coveredBy(config[slot]));
  if (!covered.some((slot) => config[slot])) return config;
  const next = { ...config };
  for (const slot of covered) delete next[slot];
  return next;
}

/**
 * Puts one garment on (or takes the slot's garment off: null). A one-piece garment takes off what it covers, and a garment picked for a
 * covered slot takes the one-piece garment off, so the last choice always shows.
 */
export function putOn<T extends Worn>(config: T, slot: ClothSlot, id: ClothId | null): T {
  const next = { ...config };
  if (id === null) {
    delete next[slot];
    return next;
  }
  for (const other of CLOTH_SLOTS) if (other !== slot && coveredBy(next[other]).includes(slot)) delete next[other];
  next[slot] = id;
  return withoutCovered(next);
}

/** The garments a config wears, in slot order (top, bottom, shoes, hair). */
export function wornClothes(worn: Worn): ClothId[] {
  const config = withoutCovered(worn);
  const out: ClothId[] = [];
  for (const slot of CLOTH_SLOTS) {
    const id = config[slot];
    if (id) out.push(id);
  }
  return out;
}

/** The slot a garment is worn on (null for an unknown id). */
export function slotOf(id: ClothId): ClothSlot | null {
  return CLOTHES.find((c) => c.id === id)?.slot ?? null;
}

/** The config without any garment (a change of body drops them all: every garment is made for one body). */
export function withoutClothes<T extends Pick<AvatarCreatorConfig, ClothSlot>>(config: T): Omit<T, ClothSlot> {
  const { top: _t, bottom: _b, shoes: _s, hair: _h, ...rest } = config;
  return rest;
}

/** True when the id is a garment of that slot made for that body. */
export function isClothFor(id: unknown, sex: Sex, slot: ClothSlot = 'top'): id is ClothId {
  return isClothId(id) && CLOTHES.some((c) => c.id === id && c.sex === sex && c.slot === slot);
}

/** The colour a hairstyle is shown in until somebody chooses one. */
export function hairColorOf(id: ClothId): HairColorId {
  const def = CLOTHES.find((c) => c.id === id);
  return def?.hairColor ?? def?.underHair ?? 'brown';
}

/** True for what lies over a hairstyle of its own: a crown, a hat, a helmet with hair below it. */
export const overHair = (id: ClothId | undefined): boolean => CLOTHES.some((c) => c.id === id && c.underHair !== undefined);

/** The colour of the hair somebody wears: the chosen one or the style's own; null without hair and for a hood or a helmet without hair under it. */
export function wornHairColor(config: Pick<AvatarCreatorConfig, 'hair' | 'hairColor'>): HairColorId | null {
  const def = CLOTHES.find((c) => c.id === config.hair);
  const own = def?.hairColor ?? def?.underHair;
  return own ? (config.hairColor ?? own) : null;
}
