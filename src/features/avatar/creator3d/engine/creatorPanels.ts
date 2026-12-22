import { isClothFor, withoutClothes } from './clothes.ts';
import { creatorConfigsEqual, normalizeCreatorConfig } from './config.ts';
import type { EyeColorId } from './face.ts';
import { isFaceFor } from './faceModels.ts';
import { CLOTH_SLOTS, type AvatarClipId, type AvatarCreatorConfig, type ClothId, type ClothSlot, type FaceId, type Sex } from './types.ts';

/** What the panels of the creator show and in which order, and the steps "undo" takes back (pure). */

/** The clips in the order of the cards: standing, greetings and feelings, dances, sitting, walking. */
export const CREATOR_CLIPS: readonly AvatarClipId[] = [
  'Idle', // i18n-ignore: clip name
  'Relaxed', // i18n-ignore: clip name
  'Hands_on_hips', // i18n-ignore: clip name
  'Wave', // i18n-ignore: clip name
  'Kiss', // i18n-ignore: clip name
  'Clap', // i18n-ignore: clip name
  'Laugh', // i18n-ignore: clip name
  'Celebrate', // i18n-ignore: clip name
  'Excited', // i18n-ignore: clip name
  'Victory', // i18n-ignore: clip name
  'Salute', // i18n-ignore: clip name
  'Bow', // i18n-ignore: clip name
  'Think', // i18n-ignore: clip name
  'Cry', // i18n-ignore: clip name
  'Yawn', // i18n-ignore: clip name
  'Macarena', // i18n-ignore: clip name
  'Twist', // i18n-ignore: clip name
  'Ymca', // i18n-ignore: clip name
  'Salsa', // i18n-ignore: clip name
  'Rumba', // i18n-ignore: clip name
  'Samba', // i18n-ignore: clip name
  'Belly_dance', // i18n-ignore: clip name
  'Hip_hop', // i18n-ignore: clip name
  'Robot', // i18n-ignore: clip name
  'Shuffle', // i18n-ignore: clip name
  'K_pop', // i18n-ignore: clip name
  'Chicken', // i18n-ignore: clip name
  'Sit', // i18n-ignore: clip name
  'Sit_clap', // i18n-ignore: clip name
  'Sit_laugh', // i18n-ignore: clip name
  'Walk', // i18n-ignore: clip name
  'Run', // i18n-ignore: clip name
];

/** What plays while the face, the clothes or the character are being set. */
export const POSING_CLIP: AvatarClipId = 'Relaxed'; // i18n-ignore: clip name
/** What plays once the avatar is saved. */
export const SAVED_CLIP: AvatarClipId = 'Celebrate'; // i18n-ignore: clip name

export const CREATOR_EYE_COLORS: readonly EyeColorId[] = ['brown', 'hazel', 'amber', 'green', 'blue', 'grey', 'violet', 'black', 'auburn'];

// ---- the clothes of the body that is not on the stage

/** What a body wears the first time it is chosen, so nobody starts undressed. */
const FIRST_CLOTHES: Readonly<Record<Sex, Partial<Record<ClothSlot, ClothId>>>> = {
  female: { top: 'female_top_navy_puffer_coat', bottom: 'female_bottom_black_leggings', shoes: 'female_shoes_white_sneakers' },
  male: { top: 'male_sweater_taupe_knit', bottom: 'male_bottom_blue_jeans', shoes: 'male_shoes_white_sneakers' },
};

/** What belongs to one body: its clothes and its face model. */
export type Outfit = Partial<Record<ClothSlot, ClothId>> & { faceId?: FaceId };
export type Wardrobe = Partial<Record<Sex, Outfit>>;

export function outfitOf(config: AvatarCreatorConfig): Outfit {
  const out: Outfit = {};
  for (const slot of CLOTH_SLOTS) if (config[slot]) out[slot] = config[slot];
  if (config.faceId) out.faceId = config.faceId;
  return out;
}

/** The other body, in what it wore last here and with the face it had (a garment or a face model is made for one body, so it cannot come along). */
export function changeBody(config: AvatarCreatorConfig, sex: Sex, wardrobe: Wardrobe): AvatarCreatorConfig {
  if (sex === config.sex) return config;
  const { faceId: _face, ...rest } = withoutClothes(config);
  const next: AvatarCreatorConfig = { ...rest, sex };
  const outfit: Outfit = wardrobe[sex] ?? FIRST_CLOTHES[sex];
  for (const slot of CLOTH_SLOTS) {
    const id = outfit[slot];
    if (isClothFor(id, sex, slot)) next[slot] = id;
  }
  if (isFaceFor(outfit.faceId, sex)) next.faceId = outfit.faceId;
  return next;
}

/** The avatar a new user starts with: dressed. An avatar that already exists is never changed by this. */
export function firstConfig(sex: Sex): AvatarCreatorConfig {
  return normalizeCreatorConfig({ sex, ...FIRST_CLOTHES[sex] });
}

// ---- undo

export interface Look {
  config: AvatarCreatorConfig;
  name: string;
}
export interface History {
  look: Look;
  past: readonly Look[];
  /** The last change: changes of the same kind close together (a slider being dragged, a name being typed) are one step. */
  last: { kind: string; at: number } | null;
}

export const MAX_UNDO = 30;
const SAME_STEP_MS = 1500;

export const startHistory = (look: Look): History => ({ look, past: [], last: null });

export function change(h: History, next: Partial<Look>, kind: string, now: number): History {
  const look = { ...h.look, ...next };
  if (look.name === h.look.name && creatorConfigsEqual(look.config, h.look.config)) return h;
  const same = kind !== '' && h.last?.kind === kind && now - h.last.at < SAME_STEP_MS;
  return { look, past: same ? h.past : [...h.past, h.look].slice(-MAX_UNDO), last: { kind, at: now } };
}

export function undo(h: History): History {
  const look = h.past[h.past.length - 1];
  return look ? { look, past: h.past.slice(0, -1), last: null } : h;
}

// ---- the ruler of the face

/** "+35", "−20", "0" */
export function signedPercent(v: number): string {
  const n = Math.round(v * 100);
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
}

export const RULER_TICKS = 41;
/** A tick of the ruler: how high, and whether it lies between the middle and the value. */
export function rulerTick(i: number, value: number): { height: number; lit: boolean; middle: boolean } {
  const half = (RULER_TICKS - 1) / 2;
  const t = (i - half) / half;
  return { height: i === half ? 24 : i % 5 === 0 ? 16 : 10, lit: value !== 0 && t * value >= 0 && Math.abs(t) <= Math.abs(value) + 0.001, middle: i === half };
}
/** The value at a position on the ruler; a small dead zone keeps the middle easy to hit. */
export function rulerValue(x: number, width: number): number {
  const v = Math.min(1, Math.max(-1, (x / Math.max(1, width)) * 2 - 1));
  return Math.abs(v) < 0.03 ? 0 : Math.round(v * 20) / 20;
}
