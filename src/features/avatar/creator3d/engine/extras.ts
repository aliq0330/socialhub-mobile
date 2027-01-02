/**
 * What is worn on a face besides its own features (pure; the owner, 2027-01-02): beard and moustache, make-up, freckles, moles and scars, and glasses.
 * Every choice is one id in the stored document, absent = without. Shown to people through `avatarCreator.extra.<key>.<id>` (the styles) and
 * `avatarCreator.tint.<id>` / `avatarCreator.hairColor.<id>` (the colours).
 */
import { HAIR_COLOR_IDS, type HairColorId } from './hairColor.ts';
import type { ClothId, Sex } from './types.ts';

export const BEARD_IDS = ['stubble', 'short', 'full', 'long', 'goatee', 'circle', 'chinstrap', 'sideburns'] as const;
export type BeardId = (typeof BEARD_IDS)[number];
export const MUSTACHE_IDS = ['natural', 'pencil', 'thick', 'handlebar', 'horseshoe', 'walrus'] as const;
export type MustacheId = (typeof MUSTACHE_IDS)[number];

export const LINER_IDS = ['thin', 'classic', 'wing', 'cat', 'smudged'] as const;
export type LinerId = (typeof LINER_IDS)[number];
export const SHADOW_IDS = ['soft', 'smoky', 'crease', 'halo', 'glitter'] as const;
export type ShadowId = (typeof SHADOW_IDS)[number];
export const BLUSH_IDS = ['apples', 'lifted', 'sun', 'contour'] as const;
export type BlushId = (typeof BLUSH_IDS)[number];

export const FRECKLE_IDS = ['light', 'nose', 'dense'] as const;
export type FreckleId = (typeof FRECKLE_IDS)[number];
export const MOLE_IDS = ['lip', 'cheek', 'eye', 'chin', 'nose'] as const;
export type MoleId = (typeof MOLE_IDS)[number];
export const SCAR_IDS = ['brow', 'cheek', 'cross', 'lip', 'nose'] as const;
export type ScarId = (typeof SCAR_IDS)[number];

export const GLASSES_IDS = ['round', 'square', 'rectangle', 'browline', 'rimless', 'catEye', 'aviator', 'oversized'] as const;
export type GlassesId = (typeof GLASSES_IDS)[number];

/** Colours of make-up (sRGB hex). The first one of each list is worn when none was chosen. */
export const LINER_COLORS = { black: '#15110f', brown: '#4a2c1d', navy: '#1b2c5c', green: '#1f5c46', plum: '#56234f', white: '#f2efe9' } as const;
export type LinerColorId = keyof typeof LINER_COLORS;
export const SHADOW_COLORS = { brown: '#7a4a33', rose: '#c2657a', copper: '#b5623a', gold: '#d6a548', champagne: '#ecd2b0', plum: '#6f3566', lilac: '#a486d6', blue: '#3f6fc4', green: '#3f8a68', smoke: '#45424a' } as const;
export type ShadowColorId = keyof typeof SHADOW_COLORS;
export const BLUSH_COLORS = { rose: '#e0566f', peach: '#f08a62', coral: '#ef6a52', berry: '#a8325a', bronze: '#a8643a' } as const;
export type BlushColorId = keyof typeof BLUSH_COLORS;
/** Colours of the frame of glasses; `metal`: 0 acetate, 1 metal. */
export const FRAME_COLORS = {
  black: { hex: '#131316', metal: 0 },
  tortoise: { hex: '#6b3a1c', metal: 0 },
  gold: { hex: '#d9ac5a', metal: 1 },
  silver: { hex: '#c9ccd2', metal: 1 },
  rose: { hex: '#d79a86', metal: 1 },
  white: { hex: '#eeebe6', metal: 0 },
  red: { hex: '#a81e2c', metal: 0 },
  navy: { hex: '#1e2f63', metal: 0 },
  green: { hex: '#1f5140', metal: 0 },
  lilac: { hex: '#a98fd6', metal: 0 },
} as const;
export type FrameColorId = keyof typeof FRAME_COLORS;
/** The glass: its colour, how dark it is at the top and at the bottom (0..1), and how much of a mirror. */
export const LENS_COLORS = {
  clear: { hex: '#dfe9ee', top: 0.05, bottom: 0.05, mirror: 0 },
  smoke: { hex: '#17181c', top: 0.9, bottom: 0.78, mirror: 0.12 },
  brown: { hex: '#4a2a16', top: 0.88, bottom: 0.5, mirror: 0.1 },
  green: { hex: '#1d3a2b', top: 0.86, bottom: 0.68, mirror: 0.12 },
  blue: { hex: '#2f63b8', top: 0.74, bottom: 0.5, mirror: 0.45 },
  rose: { hex: '#d9748c', top: 0.6, bottom: 0.3, mirror: 0.15 },
  yellow: { hex: '#eab83c', top: 0.5, bottom: 0.38, mirror: 0.12 },
  mirror: { hex: '#8d99a8', top: 0.94, bottom: 0.94, mirror: 1 },
} as const;
export type LensColorId = keyof typeof LENS_COLORS;

const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];

/** Every key of the document this module owns, with what it may hold. The order is the order they are stored in. */
export const EXTRAS = {
  beard: BEARD_IDS,
  mustache: MUSTACHE_IDS,
  beardColor: HAIR_COLOR_IDS,
  liner: LINER_IDS,
  linerColor: keys(LINER_COLORS),
  eyeshadow: SHADOW_IDS,
  eyeshadowColor: keys(SHADOW_COLORS),
  blush: BLUSH_IDS,
  blushColor: keys(BLUSH_COLORS),
  freckles: FRECKLE_IDS,
  mole: MOLE_IDS,
  scar: SCAR_IDS,
  glasses: GLASSES_IDS,
  frameColor: keys(FRAME_COLORS),
  lensColor: keys(LENS_COLORS),
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type ExtraKey = keyof typeof EXTRAS;
export const EXTRA_KEYS = Object.keys(EXTRAS) as ExtraKey[];

export interface FaceExtras {
  beard?: BeardId;
  mustache?: MustacheId;
  /** Absent = the colour of the hair (`beardColorOf`). */
  beardColor?: HairColorId;
  liner?: LinerId;
  linerColor?: LinerColorId;
  eyeshadow?: ShadowId;
  eyeshadowColor?: ShadowColorId;
  blush?: BlushId;
  blushColor?: BlushColorId;
  freckles?: FreckleId;
  mole?: MoleId;
  scar?: ScarId;
  glasses?: GlassesId;
  frameColor?: FrameColorId;
  lensColor?: LensColorId;
}

/** The keys that belong to one body: a beard to the man, make-up to the woman. The others stay when the body changes. */
const ONLY: Readonly<Partial<Record<ExtraKey, Sex>>> = {
  beard: 'male',
  mustache: 'male',
  beardColor: 'male',
  liner: 'female',
  linerColor: 'female',
  eyeshadow: 'female',
  eyeshadowColor: 'female',
  blush: 'female',
  blushColor: 'female',
};
export const extraFits = (key: ExtraKey, sex: Sex): boolean => (ONLY[key] ?? sex) === sex;
export const BODY_EXTRAS: readonly ExtraKey[] = EXTRA_KEYS.filter((k) => ONLY[k]);

/** The keys that are a style with a picture on a card (the others are colours). */
export const EXTRA_STYLES = ['beard', 'mustache', 'liner', 'eyeshadow', 'blush', 'freckles', 'mole', 'scar', 'glasses'] as const satisfies readonly ExtraKey[];
export type ExtraStyleKey = (typeof EXTRA_STYLES)[number];
export type ExtraPictureId = `${Sex}_${ExtraStyleKey}_${string}`;
/** The name of a style's picture in `assets/avatars/pictures/`. */
export const extraPicture = (sex: Sex, key: ExtraStyleKey, id: string): ExtraPictureId => `${sex}_${key}_${id}`;

/** Tolerant reader: what is not known, or not made for this body, is dropped. */
export function readExtras(raw: object, sex: Sex): FaceExtras {
  const out: Partial<Record<ExtraKey, string>> = {};
  for (const key of EXTRA_KEYS) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === 'string' && extraFits(key, sex) && (EXTRAS[key] as readonly string[]).includes(v)) out[key] = v;
  }
  return out as FaceExtras;
}

/**
 * What covers the face takes the place of what is on it: a nose guard or a visor of the glasses, a mask of both, a headpiece with a beard of its own of
 * the beard. The choice itself stays in the document and is seen again without that garment.
 */
const COVERED: Readonly<Partial<Record<ClothId, readonly ('beard' | 'glasses')[]>>> = {
  male_top_ninja: ['beard', 'glasses'],
  female_top_ninja: ['glasses'],
  male_hair_knight_helmet: ['glasses'],
  female_hair_knight_helmet: ['glasses'],
  male_hair_spartan_helmet: ['glasses'],
  female_hair_spartan_helmet: ['glasses'],
  male_hair_dark_helmet: ['glasses'],
};
export const coveredParts = (worn: readonly (ClothId | undefined)[]): readonly ('beard' | 'glasses')[] => worn.flatMap((id) => (id && COVERED[id]) || []);
/** The look as it is seen with these garments on. */
export function seenExtras<T extends FaceExtras>(look: T, worn: readonly (ClothId | undefined)[]): T {
  const hidden = coveredParts(worn);
  if (!hidden.length) return look;
  const out = { ...look };
  if (hidden.includes('beard')) for (const k of ['beard', 'mustache'] as const) delete out[k];
  if (hidden.includes('glasses')) delete out.glasses;
  return out;
}

/** A short text that changes whenever one of them changes. */
export const extrasKey = (look: FaceExtras): string => EXTRA_KEYS.map((k) => look[k] ?? '').join(',');

/** The beard goes with the hair unless it has a colour of its own; `own`: the colour the hairstyle is shown in. */
export const beardColorOf = (look: FaceExtras & { hairColor?: HairColorId }, own?: HairColorId): HairColorId => look.beardColor ?? look.hairColor ?? own ?? 'espresso';

/** The glasses' own colours when none was chosen. */
export const GLASSES_DEFAULTS: Readonly<Record<GlassesId, { frame: FrameColorId; lens: LensColorId }>> = {
  round: { frame: 'gold', lens: 'clear' },
  square: { frame: 'black', lens: 'clear' },
  rectangle: { frame: 'navy', lens: 'clear' },
  browline: { frame: 'tortoise', lens: 'clear' },
  rimless: { frame: 'silver', lens: 'clear' },
  catEye: { frame: 'red', lens: 'clear' },
  aviator: { frame: 'gold', lens: 'green' },
  oversized: { frame: 'black', lens: 'smoke' },
};
export function glassesColorsOf(look: FaceExtras): { frame: FrameColorId; lens: LensColorId } | null {
  if (!look.glasses) return null;
  const own = GLASSES_DEFAULTS[look.glasses];
  return { frame: look.frameColor ?? own.frame, lens: look.lensColor ?? own.lens };
}
