import { costsCoins } from './boutique.ts';
import { CLOTHES, type ClothDef } from './clothes.ts';
import type { ClothId, ClothSlot, Sex } from './types.ts';

/**
 * How the wardrobe is laid out in the creator (pure): hair, everyday clothes by kind, and what belongs to a costume (suits, helmets, crowns, hats) apart from both.
 * The colours of one garment are one card. A new garment gets its kind here; a test asks for it.
 */
export const HAIR_KINDS = ['short', 'medium', 'long', 'tied'] as const;
export type HairKind = (typeof HAIR_KINDS)[number];
export const WEAR_KINDS = {
  top: ['tee', 'shirt', 'knit', 'jacket', 'dress'],
  bottom: ['jeans', 'trousers', 'skirt', 'shorts'],
  shoes: ['sneakers', 'classic', 'boots'],
} as const;
export type WearSlot = keyof typeof WEAR_KINDS;
export type WearKind = (typeof WEAR_KINDS)[WearSlot][number];
/** What a costume is made of: a helmet, crown or hat; its clothes. */
export type CostumeKind = 'headwear' | 'costume';
export type ClothKind = HairKind | WearKind | CostumeKind;

/** In the order of the cards. The kind of every garment that is no other one's colour, by its name without body and slot (`male_top_white_tee`: `white_tee`), kind by kind. */
const NAMES: Readonly<Record<ClothSlot, Readonly<Partial<Record<ClothKind, string>>>>> = {
  top: {
    tee: 'white_tee pink_tee fitted_crop black_crop_tee navy_polo',
    shirt: 'blue_shirt white_blouse striped_shirt',
    knit: 'grey_hoodie lilac_hoodie sage_sweatshirt cream_sweater grey_turtleneck patterned_cardigan',
    jacket: 'varsity_jacket leather_jacket camel_blazer navy_blazer utility_jacket navy_puffer_coat dinner_jacket black_tuxedo groom_suit',
    dress: 'floral_dress bridal_gown pearl_gown champagne_gown rose_gown emerald_gown midnight_gown',
    costume: 'knight black_knight spartan ninja king royal_guard viking_tunic wizard monk queen princess witch goddess elf',
  },
  bottom: {
    jeans: 'baggy_jeans blue_jeans washed_jeans black_jeans belted_jeans blue_skinny_jeans embroidered_jeans',
    trousers: 'khaki_cargo grey_joggers cream_trousers beige_chinos navy_trousers grey_wool_trousers black_leggings',
    skirt: 'sky_plaid_skirt denim_skirt plaid_skirt polka_dot_skirt black_pencil_skirt',
    shorts: 'khaki_shorts denim_shorts',
    costume: 'viking_trousers',
  },
  shoes: {
    sneakers: 'chunky_sneakers white_sneakers black_runners high_tops purple_high_tops slip_ons trail_shoes',
    classic: 'brown_leather_shoes black_oxfords monk_straps brown_monk_straps black_ballet_flats red_bow_flats mary_janes',
    boots: 'chelsea_boots brown_boots cream_ankle_boots',
    costume: 'war_sandals viking_boots fur_boots gold_sandals',
  },
  hair: {
    short: 'black_crop brown_short choppy quiff spiky afro slicked swept_back pixie',
    medium: 'side_fringe layered curtains messy_curls auburn_bob_bangs blonde_bob',
    long: 'long_waves long_brown rose_long wavy_ombre lilac_bangs long_layers half_up elf_hair',
    tied: 'bun half_bun low_bun ponytail curly_ponytail side_braid braided_updo messy_updo',
    headwear: 'knight_helmet spartan_helmet dark_helmet dragon_helmet viking_helmet king_crown queen_crown chainmail_hood monk_hood wizard_hat witch_hat princess_braid goddess_bun',
  },
};

const nameOf = (id: ClothId) => id.replace(/^(fe)?male_[a-z]+_/, '');
const BY_NAME = new Map<string, ClothKind>();
const ORDER: string[] = [];
for (const [slot, kinds] of Object.entries(NAMES)) for (const [kind, names] of Object.entries(kinds)) {
  for (const n of names.split(' ')) {
    BY_NAME.set(`${slot}:${n}`, kind as ClothKind);
    ORDER.push(`${slot}:${n}`);
  }
}

/** The kind of a garment; a colour has the kind of its garment. Null: nobody sorted it in yet (the test fails then). */
export function kindOf(def: ClothDef): ClothKind | null {
  const own = def.dyeOf ? CLOTHES.find((c) => c.id === def.dyeOf) : def;
  return own ? (BY_NAME.get(`${own.slot}:${nameOf(own.id)}`) ?? null) : null;
}

/** One card of the wardrobe: a garment in all its colours. */
export interface Family {
  /** The garment the colours belong to. */
  id: ClothId;
  slot: ClothSlot;
  kind: ClothKind;
  /** At least one: what costs nothing first (the card shows it), then the garment as made. */
  colours: readonly ClothId[];
}

/** The garments of a body that lie on one shelf, a card per garment. `offered`: false hides one (not for sale here). */
export function shelf(sex: Sex, wanted: (kind: ClothKind, slot: ClothSlot) => boolean, offered: (id: ClothId) => boolean = () => true): readonly Family[] {
  const families = new Map<ClothId, { id: ClothId; slot: ClothSlot; kind: ClothKind; colours: ClothId[] }>();
  for (const def of CLOTHES) {
    const kind = kindOf(def);
    if (def.sex !== sex || !kind || !wanted(kind, def.slot)) continue;
    const id = def.dyeOf ?? def.id;
    const family = families.get(id) ?? { id, slot: def.slot, kind, colours: [] };
    families.set(id, family);
    if (!offered(def.id)) continue;
    if (def.id === id) family.colours.unshift(def.id);
    else family.colours.push(def.id);
  }
  const at = (f: Family) => ORDER.indexOf(`${f.slot}:${nameOf(f.id)}`);
  for (const f of families.values()) f.colours.sort((a, b) => Number(costsCoins(a)) - Number(costsCoins(b)));
  return [...families.values()].filter((f) => f.colours.length > 0).sort((a, b) => at(a) - at(b));
}

/** The kinds that have something for this body, in the order of the shelf. */
export function kindsOn<K extends ClothKind>(families: readonly Family[], order: readonly K[]): readonly K[] {
  return order.filter((k) => families.some((f) => f.kind === k));
}
