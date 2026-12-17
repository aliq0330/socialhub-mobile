/**
 * The clothes of the avatars (pure). A garment is a skinned mesh made for one body's 52-joint skeleton (`assets/avatars/clothes/`,
 * built by `tools/avatars/fit_garment.py`); it plays every clip of the body it was fitted to. Each body has one top so far.
 */
import { CLOTH_IDS, type ClothId, type Sex } from './types.ts';

export type ClothSlot = 'top';

export interface ClothDef {
  id: ClothId;
  slot: ClothSlot;
  /** The body it was fitted to. */
  sex: Sex;
}

export const CLOTHES: readonly ClothDef[] = [
  { id: 'female_top_beige_knit', slot: 'top', sex: 'female' },
  { id: 'male_sweater_taupe_knit', slot: 'top', sex: 'male' },
];

export function isClothId(v: unknown): v is ClothId {
  return typeof v === 'string' && (CLOTH_IDS as readonly string[]).includes(v);
}

/** The garments of one slot that fit this body. */
export function clothesFor(sex: Sex, slot: ClothSlot = 'top'): readonly ClothDef[] {
  return CLOTHES.filter((c) => c.sex === sex && c.slot === slot);
}

/** True when the id is a garment of that slot made for that body. */
export function isClothFor(id: unknown, sex: Sex, slot: ClothSlot = 'top'): id is ClothId {
  return isClothId(id) && CLOTHES.some((c) => c.id === id && c.sex === sex && c.slot === slot);
}
