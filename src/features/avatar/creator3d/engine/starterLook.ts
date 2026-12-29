import { normalizeCreatorConfig } from './config.ts';
import type { EyeColorId } from './face.ts';
import type { AvatarCreatorConfig, ClothId, ClothSlot, FaceId, Sex } from './types.ts';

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
      ['female_top_white_tee', ['female_bottom_baggy_jeans', 'female_bottom_black_cargo', 'female_bottom_khaki_cargo', 'female_bottom_black_wide_trousers']],
      ['female_top_pink_tee', ['female_bottom_baggy_jeans', 'female_bottom_white_baggy_jeans', 'female_bottom_black_cargo', 'female_bottom_cream_trousers']],
      ['female_top_green_tee', ['female_bottom_baggy_jeans', 'female_bottom_black_wide_trousers', 'female_bottom_cream_trousers']],
      ['female_top_grey_tee', ['female_bottom_baggy_jeans', 'female_bottom_black_cargo', 'female_bottom_khaki_cargo', 'female_bottom_cream_trousers']],
      ['female_top_burgundy_tee', ['female_bottom_baggy_jeans', 'female_bottom_white_baggy_jeans', 'female_bottom_black_wide_trousers', 'female_bottom_cream_trousers']],
      ['female_top_black_crop_tee', ['female_bottom_baggy_jeans', 'female_bottom_khaki_cargo', 'female_bottom_cream_trousers', 'female_bottom_black_cargo']],
    ],
    shoes: ['female_shoes_chunky_sneakers', 'female_shoes_pink_chunky_sneakers', 'female_shoes_white_sneakers', 'female_shoes_black_runners'],
    hair: ['female_hair_long_brown', 'female_hair_ponytail', 'female_hair_side_braid', 'female_hair_auburn_bob_bangs', 'female_hair_blonde_bob', 'female_hair_long_layers', 'female_hair_rose_long', 'female_hair_wavy_ombre', 'female_hair_half_up', 'female_hair_messy_updo', 'female_hair_half_bun', 'female_hair_curly_ponytail'],
  },
  male: {
    tops: [
      ['male_top_white_tee', ['male_bottom_baggy_jeans', 'male_bottom_black_baggy_jeans', 'male_bottom_khaki_cargo', 'male_bottom_black_cargo', 'male_bottom_grey_joggers']],
      ['male_top_green_tee', ['male_bottom_baggy_jeans', 'male_bottom_black_baggy_jeans', 'male_bottom_beige_chinos', 'male_bottom_black_cargo']],
      ['male_top_yellow_tee', ['male_bottom_baggy_jeans', 'male_bottom_black_baggy_jeans', 'male_bottom_black_cargo']],
      ['male_top_grey_tee', ['male_bottom_baggy_jeans', 'male_bottom_black_baggy_jeans', 'male_bottom_khaki_cargo', 'male_bottom_black_track_pants']],
      ['male_top_burgundy_tee', ['male_bottom_baggy_jeans', 'male_bottom_black_baggy_jeans', 'male_bottom_beige_chinos', 'male_bottom_khaki_cargo']],
      ['male_top_navy_polo', ['male_bottom_black_baggy_jeans', 'male_bottom_washed_jeans', 'male_bottom_beige_chinos', 'male_bottom_khaki_cargo']],
    ],
    shoes: ['male_shoes_chunky_sneakers', 'male_shoes_black_chunky_sneakers', 'male_shoes_white_sneakers', 'male_shoes_black_runners'],
    hair: ['male_hair_black_crop', 'male_hair_brown_short', 'male_hair_side_fringe', 'male_hair_swept_back', 'male_hair_choppy', 'male_hair_layered', 'male_hair_quiff', 'male_hair_curtains', 'male_hair_messy_curls', 'male_hair_slicked', 'male_hair_afro', 'male_hair_half_up'],
  },
};
export const STARTER_EYES: readonly EyeColorId[] = ['brown', 'hazel', 'green', 'blue', 'grey'];

/** The faces a new account may get: the friendly ones (null is the body's own face). The stern ones are there to be chosen. */
export const STARTER_FACES: Readonly<Record<Sex, readonly (FaceId | null)[]>> = {
  female: [null, 'female_sweet', 'female_round'],
  male: ['male_soft', 'male_slim', 'male_stubble'],
};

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
  const faceId = pick(seed, 'face', STARTER_FACES[sex]);
  return normalizeCreatorConfig({ sex, ...(faceId ? { faceId } : {}), eyeColor: pick(seed, 'eyes', STARTER_EYES), ...starterOutfit(sex, seed) });
}
