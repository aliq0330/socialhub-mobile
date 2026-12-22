/**
 * The clothes of the avatars (pure). A garment is a skinned mesh made for one body's 52-joint skeleton (`assets/avatars/clothes/`,
 * built by `tools/avatars/fit_garment.py` or the garment studio, `tools/garment-studio/`); it plays every clip of the body it was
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
  { id: 'female_top_navy_puffer_coat', slot: 'top', sex: 'female' },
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
