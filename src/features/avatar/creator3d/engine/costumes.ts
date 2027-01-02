/**
 * The themed costumes (pure): one tap puts on a whole outfit made of registered garments (`clothes.ts`). Nothing of a costume is stored: the look keeps
 * the garments, so each of them can be changed afterwards. The list between the marks is written by `tools/free-clothes/register.py`.
 */
import { putOn } from './clothes.ts';
import type { FaceExtras } from './extras.ts';
import { CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot, type Sex } from './types.ts';

export interface CostumeDef {
  /** Shown to people through `avatarCreator.costume.<id>`. */
  id: string;
  sex: Sex;
  wear: Readonly<Partial<Record<ClothSlot, ClothId>>>;
}

/** The beard that belongs to a costume: put on with it by whoever has none, and taken off with it again. */
export const COSTUME_BEARDS: Readonly<Record<string, Readonly<Pick<FaceExtras, 'beard' | 'mustache'>>>> = {
  male_king: { beard: 'full', mustache: 'natural' },
  male_viking: { beard: 'long', mustache: 'thick' },
  male_wizard: { beard: 'long', mustache: 'walrus' },
};

/** Without the beard of the costume that is worn now, if it is still that one. */
export function withoutCostumeBeard(config: AvatarCreatorConfig): AvatarCreatorConfig {
  const worn = COSTUMES.find((c) => isWearing(config, c));
  const own = worn && COSTUME_BEARDS[worn.id];
  if (!own || config.beard !== own.beard || config.mustache !== own.mustache) return config;
  const { beard: _beard, mustache: _mustache, ...rest } = config;
  return rest;
}

export const COSTUMES: readonly CostumeDef[] = [
  { id: 'male_knight', sex: 'male', wear: { top: 'male_top_knight', hair: 'male_hair_knight_helmet' } },
  { id: 'male_black_knight', sex: 'male', wear: { top: 'male_top_black_knight', hair: 'male_hair_dark_helmet' } },
  { id: 'male_king', sex: 'male', wear: { top: 'male_top_king', shoes: 'male_shoes_brown_boots', hair: 'male_hair_king_crown' } },
  { id: 'male_royal_guard', sex: 'male', wear: { top: 'male_top_royal_guard', hair: 'male_hair_chainmail_hood' } },
  { id: 'male_viking', sex: 'male', wear: { top: 'male_top_viking_tunic', bottom: 'male_bottom_viking_trousers', shoes: 'male_shoes_viking_boots', hair: 'male_hair_viking_helmet' } },
  { id: 'male_spartan', sex: 'male', wear: { top: 'male_top_spartan', shoes: 'male_shoes_war_sandals', hair: 'male_hair_spartan_helmet' } },
  { id: 'male_wizard', sex: 'male', wear: { top: 'male_top_wizard', shoes: 'male_shoes_brown_boots', hair: 'male_hair_wizard_hat' } },
  { id: 'male_monk', sex: 'male', wear: { top: 'male_top_monk', shoes: 'male_shoes_brown_boots', hair: 'male_hair_monk_hood' } },
  { id: 'male_ninja', sex: 'male', wear: { top: 'male_top_ninja' } },
  { id: 'female_knight', sex: 'female', wear: { top: 'female_top_knight', hair: 'female_hair_knight_helmet' } },
  { id: 'female_black_knight', sex: 'female', wear: { top: 'female_top_black_knight', hair: 'female_hair_dragon_helmet' } },
  { id: 'female_queen', sex: 'female', wear: { top: 'female_top_queen', shoes: 'female_shoes_red_bow_flats', hair: 'female_hair_queen_crown' } },
  { id: 'female_princess', sex: 'female', wear: { top: 'female_top_princess', shoes: 'female_shoes_red_bow_flats', hair: 'female_hair_princess_braid' } },
  { id: 'female_viking', sex: 'female', wear: { top: 'female_top_viking_tunic', bottom: 'female_bottom_viking_trousers', shoes: 'female_shoes_fur_boots', hair: 'female_hair_viking_helmet' } },
  { id: 'female_spartan', sex: 'female', wear: { top: 'female_top_spartan', shoes: 'female_shoes_war_sandals', hair: 'female_hair_spartan_helmet' } },
  { id: 'female_witch', sex: 'female', wear: { top: 'female_top_witch', shoes: 'female_shoes_brown_boots', hair: 'female_hair_witch_hat' } },
  { id: 'female_goddess', sex: 'female', wear: { top: 'female_top_goddess', shoes: 'female_shoes_gold_sandals', hair: 'female_hair_goddess_bun' } },
  { id: 'female_elf', sex: 'female', wear: { top: 'female_top_elf', shoes: 'female_shoes_brown_boots', hair: 'female_hair_elf_hair' } },
  { id: 'female_ninja', sex: 'female', wear: { top: 'female_top_ninja' } },
];

export function costumesFor(sex: Sex): readonly CostumeDef[] {
  return COSTUMES.filter((c) => c.sex === sex);
}

/** The whole outfit changes: a slot the costume leaves out is taken off (wings and face stay; a clean-shaven king gets a king's beard). */
export function wearCostume(config: AvatarCreatorConfig, costume: CostumeDef): AvatarCreatorConfig {
  let next = withoutCostumeBeard(config);
  for (const slot of CLOTH_SLOTS) next = putOn(next, slot, null);
  for (const slot of CLOTH_SLOTS) {
    const id = costume.wear[slot];
    if (id) next = putOn(next, slot, id);
  }
  const beard = COSTUME_BEARDS[costume.id];
  return beard && !next.beard && !next.mustache ? { ...next, ...beard } : next;
}

/** True while exactly this costume is worn. */
export function isWearing(config: AvatarCreatorConfig, costume: CostumeDef): boolean {
  return config.sex === costume.sex && CLOTH_SLOTS.every((slot) => config[slot] === costume.wear[slot]);
}
