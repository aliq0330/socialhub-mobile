/**
 * The clothes of the avatars (pure). A garment is a skinned mesh made for one body's 52-joint skeleton (`assets/avatars/clothes/`,
 * built by `tools/avatars/fit_garment.py` the garment studio, `tools/garment-studio/`, or `tools/free-clothes/`); it plays every clip of the body it was
 * fitted to. A garment belongs to one slot (top, bottom, shoes, hair) of one body; an avatar wears at most one per slot.
 */
import { CLOTH_IDS, CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot, type Sex } from './types.ts';

export type { ClothSlot } from './types.ts';

export interface ClothDef {
  id: ClothId;
  slot: ClothSlot;
  /** The body it was fitted to. */
  sex: Sex;
}

export const CLOTHES: readonly ClothDef[] = [
  { id: 'female_top_beige_knit', slot: 'top', sex: 'female' },
  { id: 'male_sweater_taupe_knit', slot: 'top', sex: 'male' },
  { id: 'female_top_navy_puffer_coat', slot: 'top', sex: 'female' },
  { id: 'female_top_pink_tee', slot: 'top', sex: 'female' },
  { id: 'female_top_striped_shirt', slot: 'top', sex: 'female' },
  { id: 'female_top_camel_blazer', slot: 'top', sex: 'female' },
  { id: 'female_top_patterned_cardigan', slot: 'top', sex: 'female' },
  { id: 'female_top_cream_sweater', slot: 'top', sex: 'female' },
  { id: 'female_top_burgundy_cable_knit', slot: 'top', sex: 'female' },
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
  { id: 'female_hair_long_brown', slot: 'hair', sex: 'female' },
  { id: 'female_hair_ponytail', slot: 'hair', sex: 'female' },
  { id: 'female_hair_side_braid', slot: 'hair', sex: 'female' },
  { id: 'female_hair_auburn_bob_bangs', slot: 'hair', sex: 'female' },
  { id: 'female_hair_blonde_bob', slot: 'hair', sex: 'female' },
  { id: 'female_hair_braided_updo', slot: 'hair', sex: 'female' },
  { id: 'female_hair_rose_long', slot: 'hair', sex: 'female' },
  { id: 'female_hair_wavy_ombre', slot: 'hair', sex: 'female' },
  { id: 'female_hair_lilac_bangs', slot: 'hair', sex: 'female' },
  { id: 'female_hair_messy_updo', slot: 'hair', sex: 'female' },
  { id: 'male_top_white_tee', slot: 'top', sex: 'male' },
  { id: 'male_top_striped_shirt', slot: 'top', sex: 'male' },
  { id: 'male_top_utility_jacket', slot: 'top', sex: 'male' },
  { id: 'male_top_blue_shirt', slot: 'top', sex: 'male' },
  { id: 'male_top_navy_blazer', slot: 'top', sex: 'male' },
  { id: 'male_top_dinner_jacket', slot: 'top', sex: 'male' },
  { id: 'male_top_navy_polo', slot: 'top', sex: 'male' },
  { id: 'male_top_grey_hoodie', slot: 'top', sex: 'male' },
  { id: 'male_top_charcoal_sweater', slot: 'top', sex: 'male' },
  { id: 'male_top_green_cable_knit', slot: 'top', sex: 'male' },
  { id: 'male_bottom_blue_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_belted_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_navy_trousers', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_khaki_cargo', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_grey_wool_trousers', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_washed_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_beige_chinos', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_black_jeans', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_khaki_shorts', slot: 'bottom', sex: 'male' },
  { id: 'male_bottom_navy_shorts', slot: 'bottom', sex: 'male' },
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
  { id: 'male_hair_black_crop', slot: 'hair', sex: 'male' },
  { id: 'male_hair_brown_short', slot: 'hair', sex: 'male' },
  { id: 'male_hair_side_fringe', slot: 'hair', sex: 'male' },
  { id: 'male_hair_swept_back', slot: 'hair', sex: 'male' },
  { id: 'male_hair_choppy', slot: 'hair', sex: 'male' },
  { id: 'male_hair_layered', slot: 'hair', sex: 'male' },
  { id: 'male_hair_quiff', slot: 'hair', sex: 'male' },
  { id: 'male_hair_spiky', slot: 'hair', sex: 'male' },
  { id: 'male_hair_afro', slot: 'hair', sex: 'male' },
  { id: 'male_hair_slicked', slot: 'hair', sex: 'male' },
];

export function isClothId(v: unknown): v is ClothId {
  return typeof v === 'string' && (CLOTH_IDS as readonly string[]).includes(v);
}

/** The garments of one slot that fit this body. */
export function clothesFor(sex: Sex, slot: ClothSlot = 'top'): readonly ClothDef[] {
  return CLOTHES.filter((c) => c.sex === sex && c.slot === slot);
}

/** The garments a config wears, in slot order (top, bottom, shoes, hair). */
export function wornClothes(config: Partial<Record<ClothSlot, ClothId | undefined>>): ClothId[] {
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
