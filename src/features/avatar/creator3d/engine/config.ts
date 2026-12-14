import { CREATOR_CLIPS, isExpressionId } from './expressions.ts';
import { CLOTHING_COLORS, EYE_COLORS, HAIR_COLORS, SKIN_TINTS, isHex } from './palettes.ts';
import { BODY_PRESETS, FACE_PRESETS, FACE_SHAPE_MORPHS, HEAD_SHAPE_MORPHS, SLIDERS, morphIdsFor, sliderById } from './sliders.ts';
import { fixOutfit } from './wardrobe.ts';
import { browHex, defaultStylizedLook, normalizeStylizedLook, paletteHex, randomStylizedLook, serializeStylizedLook, skinHex, stylizedHeightCm } from './stylized.ts';
import type { StylizedLook } from './stylizedTypes.ts';
import { CREATOR_SCHEMA_VERSION, DRESS_SLOTS, type AvatarCreatorConfig, type DressSlot, type Sex } from './types.ts';

/** Model ids of the two base characters (the asset files under `assets/avatar-creator/<sex>`). */
export const BASE_MODEL_IDS: Readonly<Record<Sex, string>> = { male: 'mh_adult_male', female: 'mh_adult_female' };
export const BASE_MODEL_VERSION = 1;

export const HEIGHT_LIMITS_CM = { min: 145, max: 215 } as const;
export const DEFAULT_HEIGHT_CM: Readonly<Record<Sex, number>> = { male: 176, female: 164 };

const SKIN_TEXTURES: Readonly<Record<Sex, readonly string[]>> = {
  male: ['young_caucasian_male', 'young_african_male', 'young_asian_male', 'middleage_caucasian_male', 'old_caucasian_male', 'realistic_male'],
  female: ['young_caucasian_female', 'young_african_female', 'young_asian_female', 'middleage_caucasian_female', 'old_caucasian_female', 'realistic_female'],
};
/** Skin picture baked from the sculpted head of the `realistic` face preset (its brows are painted on). */
export const REALISTIC_SKIN: Readonly<Record<Sex, string>> = { male: 'realistic_male', female: 'realistic_female' };
export function skinTexturesFor(sex: Sex): readonly string[] {
  return SKIN_TEXTURES[sex];
}
/** Brow style without brow cards (for painted brows, e.g. the realistic skin). */
export const BROW_NONE = 'none';
/** Brow cards that go with the classic face per sex (the defaults before the realistic face). */
export const CLASSIC_BROW: Readonly<Record<Sex, string>> = { male: 'eyebrow001', female: 'eyebrow009' };
export const BROW_STYLES = ['eyebrow001', 'eyebrow002', 'eyebrow003', 'eyebrow004', 'eyebrow005', 'eyebrow006', 'eyebrow007', 'eyebrow008', 'eyebrow009', 'eyebrow010', 'eyebrow011', 'eyebrow012'] as const;

const DEFAULT_CLOTHES: Readonly<Record<Sex, Partial<Record<DressSlot, string>>>> = {
  male: { top: 'top_tee', bottom: 'bottom_jeans', shoes: 'shoes_sneakers' },
  female: { top: 'top_tank', bottom: 'bottom_jeans', shoes: 'shoes_sneakers' },
};

export function createDefaultCreatorConfig(sex: Sex, now: string = new Date(0).toISOString()): AvatarCreatorConfig {
  return {
    schemaVersion: CREATOR_SCHEMA_VERSION,
    sex,
    baseModel: { modelId: BASE_MODEL_IDS[sex], modelVersion: BASE_MODEL_VERSION },
    // New avatars start with the realistic face (shape + baked skin + painted brows); the classic face shapes, skins and brow
    // cards stay available. Saved avatars keep what they stored.
    morphs: { faceRealistic: 1 },
    heightCm: DEFAULT_HEIGHT_CM[sex],
    appearance: {
      skinTexture: REALISTIC_SKIN[sex],
      skinTint: '#FFFFFF',
      skinGloss: 0.2,
      freckles: 0,
      moles: 0,
      irisSize: 0,
      eyeColorLeft: 'brown',
      eyeColorRight: 'brown',
      browStyle: BROW_NONE,
      browColor: '#3A2A20',
      hairColor: '#5A3E2B',
      beardColor: '#4A3426',
    },
    hair: { styleId: sex === 'male' ? 'hair_short02' : 'hair_long' },
    beard: { styleId: null },
    clothing: { ...DEFAULT_CLOTHES[sex] },
    clothingColors: {},
    expression: 'neutral',
    idleClip: 'Idle', // i18n-ignore: clip name inside the GLB file
    updatedAt: now,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const id = (v: unknown, fallback: string | null) => (typeof v === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(v) ? v : fallback);

/**
 * Tolerant reader: anything stored (older or newer versions, hand-edited JSON) becomes a valid config. Values are clamped, bad
 * colours fall back, unknown morph ids are kept (a newer app may know them) but clamped to -1..1.
 */
export function normalizeCreatorConfig(input: unknown): AvatarCreatorConfig {
  const raw = isRecord(input) ? input : {};
  const sex: Sex = raw.sex === 'female' ? 'female' : 'male';
  const base = createDefaultCreatorConfig(sex);
  const morphs: Record<string, number> = {};
  if (isRecord(raw.morphs)) {
    for (const [k, v] of Object.entries(raw.morphs)) {
      if (!/^[A-Za-z][A-Za-z0-9]{0,47}$/.test(k) || typeof v !== 'number' || !Number.isFinite(v)) continue;
      const def = sliderById(k);
      const lo = def?.range === 'unipolar' || HEAD_SHAPE_MORPHS.includes(k) ? 0 : -1;
      const val = Math.min(1, Math.max(lo, v));
      if (val !== 0) morphs[k] = val;
    }
  } else {
    Object.assign(morphs, base.morphs);
  }
  const ap = isRecord(raw.appearance) ? raw.appearance : {};
  const skinTexture = id(ap.skinTexture, base.appearance.skinTexture)!;
  const appearance: AvatarCreatorConfig['appearance'] = {
    skinTexture: SKIN_TEXTURES[sex].includes(skinTexture) ? skinTexture : base.appearance.skinTexture,
    skinTint: isHex(ap.skinTint) ? ap.skinTint.toUpperCase() : base.appearance.skinTint,
    skinGloss: num(ap.skinGloss, 0, 1, base.appearance.skinGloss),
    freckles: num(ap.freckles, 0, 1, base.appearance.freckles),
    moles: num(ap.moles, 0, 1, base.appearance.moles),
    irisSize: num(ap.irisSize, -1, 1, base.appearance.irisSize),
    eyeColorLeft: EYE_COLORS.some((e) => e.id === ap.eyeColorLeft) ? (ap.eyeColorLeft as string) : base.appearance.eyeColorLeft,
    eyeColorRight: EYE_COLORS.some((e) => e.id === ap.eyeColorRight) ? (ap.eyeColorRight as string) : base.appearance.eyeColorRight,
    browStyle: (BROW_STYLES as readonly string[]).includes(ap.browStyle as string) || ap.browStyle === BROW_NONE ? (ap.browStyle as string) : base.appearance.browStyle,
    browColor: isHex(ap.browColor) ? ap.browColor.toUpperCase() : base.appearance.browColor,
    hairColor: isHex(ap.hairColor) ? ap.hairColor.toUpperCase() : base.appearance.hairColor,
    beardColor: isHex(ap.beardColor) ? ap.beardColor.toUpperCase() : base.appearance.beardColor,
  };
  const clothing: Partial<Record<DressSlot, string>> = {};
  if (isRecord(raw.clothing)) {
    for (const slot of DRESS_SLOTS) {
      const v = id(raw.clothing[slot], null);
      if (v) clothing[slot] = v;
    }
    if (clothing.fullBody) {
      delete clothing.top;
      delete clothing.bottom;
    }
  } else {
    Object.assign(clothing, base.clothing);
  }
  const clothingColors: Record<string, string> = {};
  if (isRecord(raw.clothingColors)) {
    for (const [k, v] of Object.entries(raw.clothingColors)) if (id(k, null) && isHex(v)) clothingColors[k] = v.toUpperCase();
  }
  const hair = isRecord(raw.hair) ? id(raw.hair.styleId, null) : base.hair.styleId;
  const beard = isRecord(raw.beard) ? id(raw.beard.styleId, null) : null;
  const expression = typeof raw.expression === 'string' && isExpressionId(raw.expression) ? raw.expression : 'neutral';
  const idleClip = (CREATOR_CLIPS as readonly string[]).includes(raw.idleClip as string) ? (raw.idleClip as string) : base.idleClip;
  const out: AvatarCreatorConfig = {
    schemaVersion: CREATOR_SCHEMA_VERSION,
    sex,
    baseModel: { modelId: BASE_MODEL_IDS[sex], modelVersion: BASE_MODEL_VERSION },
    morphs,
    heightCm: num(raw.heightCm, HEIGHT_LIMITS_CM.min, HEIGHT_LIMITS_CM.max, base.heightCm),
    appearance,
    hair: { styleId: hair },
    beard: { styleId: sex === 'male' ? beard : null },
    clothing,
    clothingColors,
    expression,
    idleClip,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.length <= 40 ? raw.updatedAt : base.updatedAt,
  };
  return isRecord(raw.stylized) ? withStylizedLook(out, normalizeStylizedLook(raw.stylized, sex)) : out;
}

// ---- stylized avatars -----------------------------------------------------------------------------------------------------------

/**
 * Puts a stylized look on a config and keeps the classic fields that the light stand-ins read in step with it: the body's fixed
 * height, the skin, hair and brow colours.
 */
export function withStylizedLook(config: AvatarCreatorConfig, look: StylizedLook): AvatarCreatorConfig {
  const hair = look.worn.hair ? paletteHex(look.hairColor) : config.appearance.hairColor;
  return {
    ...config,
    heightCm: stylizedHeightCm(config.sex),
    appearance: { ...config.appearance, skinTint: skinHex(look), hairColor: hair, browColor: browHex(look) },
    stylized: look,
  };
}

/** A new stylized avatar of one sex (the app's default avatar). */
export function createStylizedConfig(sex: Sex, now?: string): AvatarCreatorConfig {
  return withStylizedLook(createDefaultCreatorConfig(sex, now), defaultStylizedLook(sex));
}

/** A random stylized avatar of one sex. */
export function randomStylizedConfig(sex: Sex, seed: number): AvatarCreatorConfig {
  return withStylizedLook(createDefaultCreatorConfig(sex), randomStylizedLook(sex, seededRandom(seed)));
}

/** Switching sex starts the other body from its defaults, keeping the skin tone, eyes, brows and hair colour. */
export function switchStylizedSex(config: AvatarCreatorConfig, sex: Sex): AvatarCreatorConfig {
  if (config.sex === sex && config.stylized) return config;
  const keep = config.stylized;
  const next = createStylizedConfig(sex, config.updatedAt);
  if (!keep) return next;
  const look: StylizedLook = { ...next.stylized!, skin: keep.skin, eyes: keep.eyes, brow: keep.brow, hairColor: keep.hairColor };
  if (keep.dance) look.dance = keep.dance;
  return { ...withStylizedLook(next, look), expression: config.expression, idleClip: config.idleClip };
}

/** A creator config opened in the stylized creator: a look saved before the stylized avatars becomes the default of its sex. */
export function asStylized(config: AvatarCreatorConfig): AvatarCreatorConfig {
  if (config.stylized) return config;
  return { ...createStylizedConfig(config.sex, config.updatedAt), expression: config.expression, idleClip: config.idleClip };
}

/** Compact JSON for storage: zero morphs dropped, values rounded to 3 decimals, colours of unworn items dropped. */
export function serializeCreatorConfig(config: AvatarCreatorConfig): Record<string, unknown> {
  const morphs: Record<string, number> = {};
  for (const k of Object.keys(config.morphs).sort()) {
    const v = Math.round((config.morphs[k] ?? 0) * 1000) / 1000;
    if (v !== 0) morphs[k] = v;
  }
  const worn = new Set<string>([...Object.values(config.clothing).filter((v): v is string => !!v)]);
  const clothingColors: Record<string, string> = {};
  for (const [k, v] of Object.entries(config.clothingColors)) if (worn.has(k) && v !== '#FFFFFF') clothingColors[k] = v;
  const out: Record<string, unknown> = { ...config, morphs, heightCm: Math.round(config.heightCm * 10) / 10, clothingColors };
  if (config.stylized) out.stylized = serializeStylizedLook(config.stylized, config.sex);
  else delete out.stylized;
  return out;
}

/** Stored size limit of the JSON (the database column check is 16000 bytes). */
export const CREATOR_CONFIG_MAX_BYTES = 16000;

export function creatorConfigBytes(config: AvatarCreatorConfig): number {
  const json = JSON.stringify(serializeCreatorConfig(config));
  let bytes = 0;
  for (let i = 0; i < json.length; i++) bytes += json.charCodeAt(i) < 0x80 ? 1 : json.charCodeAt(i) < 0x800 ? 2 : 3;
  return bytes;
}

export function setMorph(config: AvatarCreatorConfig, morphId: string, value: number): AvatarCreatorConfig {
  const morphs = { ...config.morphs };
  if (value === 0) delete morphs[morphId];
  else morphs[morphId] = value;
  return { ...config, morphs };
}

/**
 * Face shape preset: resets the head-shape targets and the face width/length, then applies the preset. The `realistic` preset
 * also picks its baked skin picture and removes the brow cards (that picture has the brows painted on); the user can change both.
 * A classic preset applied over the realistic picture switches back to the first classic skin and the classic brow cards.
 */
export function applyFacePreset(config: AvatarCreatorConfig, presetId: string): AvatarCreatorConfig {
  const preset = FACE_PRESETS[presetId];
  if (!preset) return config;
  const morphs = { ...config.morphs };
  for (const k of [...HEAD_SHAPE_MORPHS, 'faceWidth', 'faceLength']) delete morphs[k];
  const next = { ...config, morphs: { ...morphs, ...preset } };
  if (presetId === 'realistic') return { ...next, appearance: { ...next.appearance, skinTexture: REALISTIC_SKIN[config.sex], browStyle: BROW_NONE } };
  // A classic shape with the realistic picture would show that face's painted features in the wrong places: go back to the
  // classic skin and brow cards. A classic skin the user picked is kept.
  if (config.appearance.skinTexture !== REALISTIC_SKIN[config.sex]) return next;
  const browStyle = config.appearance.browStyle === BROW_NONE ? CLASSIC_BROW[config.sex] : config.appearance.browStyle;
  return { ...next, appearance: { ...next.appearance, skinTexture: SKIN_TEXTURES[config.sex][0]!, browStyle } };
}

/** Body type preset: resets the body sliders, then applies the preset (face and head stay). */
export function applyBodyPreset(config: AvatarCreatorConfig, presetId: string): AvatarCreatorConfig {
  const preset = BODY_PRESETS[presetId];
  if (!preset) return config;
  const morphs = { ...config.morphs };
  for (const s of SLIDERS) if (s.category === 'body' && s.group !== 'neckHead') delete morphs[s.id];
  return { ...config, morphs: { ...morphs, ...preset } };
}

/** Switching sex keeps face and body sliders both models share and the colours; clothing and hair restart from defaults. */
export function switchSex(config: AvatarCreatorConfig, sex: Sex): AvatarCreatorConfig {
  if (config.sex === sex) return config;
  const next = createDefaultCreatorConfig(sex, config.updatedAt);
  const allowed = new Set(morphIdsFor(sex));
  const morphs: Record<string, number> = {};
  for (const [k, v] of Object.entries(config.morphs)) if (allowed.has(k)) morphs[k] = v;
  const keep = config.appearance;
  // same skin picture for the other sex (ids end in the sex), and painted brows only where they were painted before
  const sameSkin = `${keep.skinTexture.replace(/_(male|female)$/, '')}_${sex}`;
  const skinTexture = SKIN_TEXTURES[sex].includes(sameSkin) ? sameSkin : next.appearance.skinTexture;
  const browStyle = keep.browStyle === BROW_NONE ? BROW_NONE : CLASSIC_BROW[sex];
  return {
    ...next,
    morphs,
    appearance: { ...next.appearance, skinTexture, browStyle, skinTint: keep.skinTint, skinGloss: keep.skinGloss, freckles: keep.freckles, moles: keep.moles, irisSize: keep.irisSize, eyeColorLeft: keep.eyeColorLeft, eyeColorRight: keep.eyeColorRight, browColor: keep.browColor, hairColor: keep.hairColor },
    expression: config.expression,
  };
}

/** Small deterministic PRNG (mulberry32), so a random look can be reproduced from its seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A plausible random person: moderate slider values (most features near average, a few stronger), a face shape, real items
 * from the given lists and palette colours.
 */
export function randomCreatorConfig(sex: Sex, seed: number, items: RandomItems): AvatarCreatorConfig {
  return finishRandom(rawRandom(sex, seed, items), seed);
}

export interface RandomItems {
  hair: readonly string[];
  beard: readonly string[];
  top: readonly string[];
  bottom: readonly string[];
  shoes: readonly string[];
}

function rawRandom(sex: Sex, seed: number, items: { hair: readonly string[]; beard: readonly string[]; top: readonly string[]; bottom: readonly string[]; shoes: readonly string[] }): AvatarCreatorConfig {
  const rnd = seededRandom(seed);
  const pick = <T,>(list: readonly T[]): T | undefined => (list.length ? list[Math.floor(rnd() * list.length)] : undefined);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5; // -1..1, centred
  const c = createDefaultCreatorConfig(sex);
  const morphs: Record<string, number> = {};
  for (const s of SLIDERS) {
    if (s.sexes && !s.sexes.includes(sex)) continue;
    const v = Math.round(gauss() * (s.category === 'body' ? 0.55 : 0.7) * 1000) / 1000;
    if (v !== 0 && s.id !== 'age') morphs[s.id] = v;
  }
  morphs.age = Math.round((rnd() * 0.6 - 0.2) * 1000) / 1000;
  morphs[pick(FACE_SHAPE_MORPHS)!] = 1;
  const hair = pick(items.hair) ?? null;
  return {
    ...c,
    morphs,
    heightCm: Math.round(DEFAULT_HEIGHT_CM[sex] + gauss() * 14),
    appearance: {
      ...c.appearance,
      skinTexture: pick(SKIN_TEXTURES[sex].slice(0, 3))!,
      skinTint: pick(SKIN_TINTS)!.hex,
      eyeColorLeft: pick(EYE_COLORS)!.id,
      eyeColorRight: '',
      browStyle: pick(BROW_STYLES)!,
      hairColor: pick(HAIR_COLORS)!.hex,
      freckles: rnd() < 0.25 ? Math.round((0.2 + rnd() * 0.6) * 100) / 100 : 0,
      moles: rnd() < 0.3 ? Math.round(rnd() * 60) / 100 : 0,
      irisSize: Math.round((rnd() * 0.6 - 0.3) * 100) / 100,
    },
    hair: { styleId: hair },
    beard: { styleId: sex === 'male' && rnd() < 0.4 ? (pick(items.beard) ?? null) : null },
    clothing: { top: pick(items.top), bottom: pick(items.bottom), shoes: pick(items.shoes) },
    clothingColors: {},
  } as AvatarCreatorConfig;
}

/** Fills the derived fields of a random look (right eye follows left, colours of the picked clothes). */
function finishRandom(config: AvatarCreatorConfig, seed: number): AvatarCreatorConfig {
  const rnd = seededRandom(seed ^ 0x5bd1e995);
  const appearance = { ...config.appearance, eyeColorRight: config.appearance.eyeColorLeft, browColor: config.appearance.hairColor, beardColor: config.appearance.hairColor };
  const clothingColors: Record<string, string> = {};
  for (const v of Object.values(config.clothing)) if (v) clothingColors[v] = CLOTHING_COLORS[Math.floor(rnd() * CLOTHING_COLORS.length)]!.hex;
  const clothing = Object.fromEntries(Object.entries(config.clothing).filter(([, v]) => !!v)) as Partial<Record<DressSlot, string>>;
  return fixOutfit({ ...config, appearance, clothing, clothingColors });
}

export type CreatorIssue = 'unknown_morph' | 'unknown_item' | 'wrong_slot' | 'too_large' | 'wrong_model';

/**
 * Checks a config against the base model it will be applied to (the manifest's morphs and items). Returns issue codes; the UI
 * translates them. A config with issues still renders (unknown parts are skipped), it is only refused on save.
 */
export function validateCreatorConfig(
  config: AvatarCreatorConfig,
  known: { morphs: ReadonlySet<string>; items: ReadonlyMap<string, string> },
): CreatorIssue[] {
  const issues = new Set<CreatorIssue>();
  if (config.baseModel.modelId !== BASE_MODEL_IDS[config.sex]) issues.add('wrong_model');
  for (const k of Object.keys(config.morphs)) if (!known.morphs.has(k)) issues.add('unknown_morph');
  const check = (slot: string, itemId: string | null | undefined) => {
    if (!itemId) return;
    const s = known.items.get(itemId);
    if (!s) issues.add('unknown_item');
    else if (s !== slot) issues.add('wrong_slot');
  };
  check('hair', config.hair.styleId);
  check('beard', config.beard.styleId);
  for (const slot of DRESS_SLOTS) check(slot, config.clothing[slot]);
  if (creatorConfigBytes(config) > CREATOR_CONFIG_MAX_BYTES) issues.add('too_large');
  return [...issues];
}

/** Stable JSON comparison (key order independent), for undo history and "unsaved changes". */
export function creatorConfigsEqual(a: AvatarCreatorConfig, b: AvatarCreatorConfig): boolean {
  return stable(serializeCreatorConfig({ ...a, updatedAt: '' })) === stable(serializeCreatorConfig({ ...b, updatedAt: '' }));
}

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (isRecord(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}
