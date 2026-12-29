import { CLOTHES, coveredBy, slotOf } from './clothes.ts';
import { CLOTH_SLOTS, type ClothId, type ClothSlot, type Sex } from './types.ts';

/**
 * What an avatar wears while a garment cannot be fetched (pure; docs/ONLINE-FILES.md): a plain white t-shirt, jeans, trainers and layered hair. These, and only
 * these, travel with the app (`tools/packs.mjs`), so nobody ever stands there undressed because the line is bad.
 */
export const PLAIN_OUTFIT: Readonly<Record<Sex, Readonly<Record<ClothSlot, ClothId>>>> = {
  female: { top: 'female_top_white_tee', bottom: 'female_bottom_baggy_jeans', shoes: 'female_shoes_chunky_sneakers', hair: 'female_hair_long_layers' },
  male: { top: 'male_top_white_tee', bottom: 'male_bottom_baggy_jeans', shoes: 'male_shoes_chunky_sneakers', hair: 'male_hair_layered' },
};

/**
 * The garments to put on when `lost` (of the ones worn) did not arrive, in the order of the slots. A one-piece garment leaves every slot empty that it covered:
 * those get their plain piece too. What the avatar did not wear by choice stays off, and hair stays off under a hood that did arrive.
 */
export function standIns(worn: readonly ClothId[], lost: ReadonlySet<ClothId>): ClothId[] {
  const sex = CLOTHES.find((c) => c.id === worn[0])?.sex;
  if (!sex || lost.size === 0) return [...worn];
  const kept = worn.filter((id) => !lost.has(id));
  const taken = new Set<ClothSlot>(kept.flatMap((id) => [slotOf(id)!, ...coveredBy(id)]));
  const empty = new Set([...lost].flatMap((id) => [slotOf(id)!, ...coveredBy(id)]).filter((slot) => !taken.has(slot)));
  const by = new Map<ClothSlot, ClothId>(kept.map((id) => [slotOf(id)!, id]));
  for (const slot of empty) by.set(slot, PLAIN_OUTFIT[sex][slot]);
  return CLOTH_SLOTS.flatMap((slot) => by.get(slot) ?? []);
}
