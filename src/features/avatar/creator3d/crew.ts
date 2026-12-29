import { normalizeCreatorConfig } from './engine/config.ts';
import type { AvatarCreatorConfig } from './engine/types.ts';

/**
 * Looks for the players a computer plays in a game that shows avatars (Gemideki Hain): everybody can be told from the others at a glance. They
 * share trousers and shoes, so that eight people do not bring eight sets of pictures.
 */
const LOOKS = [
  { sex: 'male', top: 'male_top_utility_jacket', bottom: 'male_bottom_khaki_cargo', shoes: 'male_shoes_brown_boots', hair: 'male_hair_black_crop' },
  { sex: 'female', top: 'female_top_lilac_hoodie', bottom: 'female_bottom_black_leggings', shoes: 'female_shoes_white_sneakers', hair: 'female_hair_lilac_bangs' },
  { sex: 'male', top: 'male_top_viking_tunic', bottom: 'male_bottom_viking_trousers', shoes: 'male_shoes_viking_boots', hair: 'male_hair_viking_helmet' },
  { sex: 'female', top: 'female_top_navy_puffer_coat', bottom: 'female_bottom_black_leggings', shoes: 'female_shoes_white_sneakers', hair: 'female_hair_ponytail' },
  { sex: 'male', top: 'male_top_ninja' },
  { sex: 'female', top: 'female_top_burgundy_cable_knit', bottom: 'female_bottom_blue_skinny_jeans', shoes: 'female_shoes_white_sneakers', hair: 'female_hair_auburn_bob_bangs' },
  { sex: 'male', top: 'male_top_varsity_jacket', bottom: 'male_bottom_khaki_cargo', shoes: 'male_shoes_brown_boots', hair: 'male_hair_afro' },
  { sex: 'female', top: 'female_top_elf', shoes: 'female_shoes_brown_boots', hair: 'female_hair_elf_hair' },
] as const;

const made: AvatarCreatorConfig[] = [];
export const CREW_LOOKS = LOOKS.length;
export function crewCreatorConfig(n: number): AvatarCreatorConfig {
  const i = ((n % LOOKS.length) + LOOKS.length) % LOOKS.length;
  return (made[i] ??= normalizeCreatorConfig(LOOKS[i]));
}
