import { putOn } from './clothes.ts';
import { CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot } from './types.ts';

/**
 * The garments that cost coins (docs/PLACES.md §7). The server has the same list with its prices (`wardrobe_items`, `place_prices`) and refuses to save a look with one
 * that has not been bought; everything else in the wardrobe is free. A test compares the two lists.
 */
export const BOUTIQUE: Readonly<Partial<Record<ClothId, number>>> = {
  female_top_bridal_gown: 500,
  female_top_pearl_gown: 420,
  female_top_champagne_gown: 300,
  female_top_rose_gown: 380,
  female_top_emerald_gown: 260,
  female_top_midnight_gown: 360,
  female_top_black_blazer: 140,
  female_shoes_bridal_flats: 80,
  male_top_black_tuxedo: 420,
  male_top_wine_tuxedo: 420,
  male_top_groom_suit: 300,
  male_top_emerald_tuxedo: 360,
  male_bottom_black_dress_trousers: 90,
  male_shoes_white_oxfords: 80,
};

/** What one is married in: one of these belongs to the ceremony. */
export const WEDDING_WEAR: readonly ClothId[] = [
  'female_top_bridal_gown',
  'female_top_champagne_gown',
  'female_top_pearl_gown',
  'male_top_black_tuxedo',
  'male_top_groom_suit',
  'male_top_wine_tuxedo',
];

export const costsCoins = (id: ClothId | undefined): boolean => id !== undefined && BOUTIQUE[id] !== undefined;

/** A look with the clothes that were only tried on taken off: something of one's own (`own`) comes in their place, also where a gown covered it. */
export function withoutTried(config: AvatarCreatorConfig, tried: readonly ClothId[], own: Readonly<Partial<Record<ClothSlot, ClothId>>>): AvatarCreatorConfig {
  let next = config;
  for (const slot of CLOTH_SLOTS) if (next[slot] && tried.includes(next[slot]!)) next = putOn(next, slot, own[slot] ?? null);
  for (const slot of ['bottom', 'shoes'] as const) if (!next[slot] && tried.some((id) => id.includes('gown')) && own[slot]) next = putOn(next, slot, own[slot]!);
  return next;
}
