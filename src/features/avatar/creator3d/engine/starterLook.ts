import { normalizeCreatorConfig } from './config.ts';
import type { EyeColorId } from './face.ts';
import type { AvatarCreatorConfig, ClothId, ClothSlot, Sex } from './types.ts';

/**
 * The avatar a new account starts with (the owner, 2026-12-27: a plain t-shirt with trousers, shoes and hair that suit it, and not
 * the same for every account). The look is drawn from the account's id: it differs from account to account, and one account that
 * closes the creator and comes back finds the same one. An avatar that already exists is never changed by this.
 */
export type StarterOutfit = Readonly<Record<ClothSlot, ClothId>>;

interface Rack {
  /** Each plain t-shirt with the trousers that go with it. */
  tops: ReadonlyArray<readonly [ClothId, readonly ClothId[]]>;
  shoes: readonly ClothId[];
  hair: readonly ClothId[];
}

export const STARTER_RACKS: Readonly<Record<Sex, Rack>> = {
  female: {
    tops: [
      ['female_top_pink_tee', ['female_bottom_blue_skinny_jeans', 'female_bottom_black_leggings', 'female_bottom_khaki_cargo', 'female_bottom_cream_trousers']],
      ['female_top_green_tee', ['female_bottom_blue_skinny_jeans', 'female_bottom_black_leggings', 'female_bottom_cream_trousers']],
      ['female_top_yellow_tee', ['female_bottom_blue_skinny_jeans', 'female_bottom_black_leggings', 'female_bottom_cream_trousers']],
      ['female_top_grey_tee', ['female_bottom_blue_skinny_jeans', 'female_bottom_black_leggings', 'female_bottom_khaki_cargo', 'female_bottom_cream_trousers']],
      ['female_top_burgundy_tee', ['female_bottom_blue_skinny_jeans', 'female_bottom_black_leggings', 'female_bottom_khaki_cargo', 'female_bottom_cream_trousers']],
      ['female_top_black_crop_tee', ['female_bottom_blue_skinny_jeans', 'female_bottom_khaki_cargo', 'female_bottom_cream_trousers', 'female_bottom_black_leggings']],
    ],
    shoes: ['female_shoes_white_sneakers', 'female_shoes_black_runners', 'female_shoes_slip_ons', 'female_shoes_purple_high_tops'],
    hair: ['female_hair_long_brown', 'female_hair_ponytail', 'female_hair_side_braid', 'female_hair_auburn_bob_bangs', 'female_hair_blonde_bob', 'female_hair_braided_updo', 'female_hair_rose_long', 'female_hair_wavy_ombre', 'female_hair_lilac_bangs', 'female_hair_messy_updo'],
  },
  male: {
    tops: [
      ['male_top_white_tee', ['male_bottom_blue_jeans', 'male_bottom_black_jeans', 'male_bottom_washed_jeans', 'male_bottom_beige_chinos', 'male_bottom_khaki_cargo', 'male_bottom_navy_trousers']],
      ['male_top_green_tee', ['male_bottom_blue_jeans', 'male_bottom_black_jeans', 'male_bottom_washed_jeans', 'male_bottom_beige_chinos']],
      ['male_top_yellow_tee', ['male_bottom_blue_jeans', 'male_bottom_black_jeans', 'male_bottom_washed_jeans', 'male_bottom_navy_trousers']],
      ['male_top_grey_tee', ['male_bottom_blue_jeans', 'male_bottom_black_jeans', 'male_bottom_beige_chinos', 'male_bottom_khaki_cargo', 'male_bottom_navy_trousers']],
      ['male_top_burgundy_tee', ['male_bottom_blue_jeans', 'male_bottom_black_jeans', 'male_bottom_washed_jeans', 'male_bottom_beige_chinos', 'male_bottom_khaki_cargo']],
      ['male_top_navy_polo', ['male_bottom_black_jeans', 'male_bottom_washed_jeans', 'male_bottom_beige_chinos', 'male_bottom_khaki_cargo', 'male_bottom_grey_wool_trousers']],
    ],
    shoes: ['male_shoes_white_sneakers', 'male_shoes_black_runners', 'male_shoes_slip_ons', 'male_shoes_high_tops'],
    hair: ['male_hair_black_crop', 'male_hair_brown_short', 'male_hair_side_fringe', 'male_hair_swept_back', 'male_hair_choppy', 'male_hair_layered', 'male_hair_quiff', 'male_hair_spiky', 'male_hair_afro', 'male_hair_slicked'],
  },
};
export const STARTER_EYES: readonly EyeColorId[] = ['brown', 'hazel', 'green', 'blue', 'grey'];

/** A number for each question asked of a seed: one letter more or less gives quite another one (FNV-1a, stirred at the end). */
function draw(seed: string, question: string, count: number): number {
  const text = `${question}:${seed}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) % count;
}
const pick = <T>(seed: string, question: string, of: readonly T[]): T => of[draw(seed, question, of.length)]!;

export function starterOutfit(sex: Sex, seed: string): StarterOutfit {
  const rack = STARTER_RACKS[sex];
  const [top, bottoms] = pick(seed, `${sex}.top`, rack.tops);
  return { top, bottom: pick(seed, `${sex}.bottom`, bottoms), shoes: pick(seed, `${sex}.shoes`, rack.shoes), hair: pick(seed, `${sex}.hair`, rack.hair) };
}

export function starterConfig(seed: string): AvatarCreatorConfig {
  const sex = pick<Sex>(seed, 'sex', ['female', 'male']);
  return normalizeCreatorConfig({ sex, eyeColor: pick(seed, 'eyes', STARTER_EYES), ...starterOutfit(sex, seed) });
}
