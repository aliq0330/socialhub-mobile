import { avatarClip, readClip } from './animations.ts';
import { isClothFor, withoutCovered } from './clothes.ts';
import { readExtras } from './extras.ts';
import { faceLooksEqual, isBrowColor, isEyeColor, isLipColor, normalizeFaceValues } from './face.ts';
import { isFaceFor } from './faceModels.ts';
import { isHairColor } from './hairColor.ts';
import { isSkinTone } from './skin.ts';
import { CLOTH_SLOTS, CREATOR_SCHEMA_VERSION, SEXES, type AvatarCreatorConfig, type Sex } from './types.ts';
import { isWingId } from './wings.ts';

/** Standing height in centimetres (fixed: the models are made 1.9 m and scaled to these). */
export const AVATAR_HEIGHT_CM: Readonly<Record<Sex, number>> = { male: 178, female: 166 };

export function createDefaultCreatorConfig(sex: Sex, now: string = new Date(0).toISOString()): AvatarCreatorConfig {
  return { schemaVersion: CREATOR_SCHEMA_VERSION, sex, updatedAt: now };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Tolerant reader: anything stored (older or newer versions, hand-edited JSON) becomes a valid config. A look saved by the old
 * creator keeps only its sex; everything else of it is gone with the old models. A garment that does not fit the body is dropped.
 * The face settings are kept on a change of sex (every face takes the same settings); a face model of the other body is dropped.
 */
export function normalizeCreatorConfig(input: unknown): AvatarCreatorConfig {
  const raw = isRecord(input) ? input : {};
  const sex: Sex = SEXES.includes(raw.sex as Sex) ? (raw.sex as Sex) : 'male';
  const config = createDefaultCreatorConfig(sex, typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined);
  const clip = readClip(raw.animation);
  if (clip) config.animation = clip;
  for (const slot of CLOTH_SLOTS) {
    const id = raw[slot];
    if (isClothFor(id, sex, slot)) config[slot] = id;
  }
  for (const slot of CLOTH_SLOTS) if (config[slot] && !withoutCovered(config)[slot]) delete config[slot];
  if (isWingId(raw.wings)) config.wings = raw.wings;
  if (isFaceFor(raw.faceId, sex)) config.faceId = raw.faceId;
  // the face: unknown sliders and colours are dropped, values are kept in -1..1 (a face saved before version 4 is the face as made)
  const face = normalizeFaceValues(raw.face);
  if (face) config.face = face;
  if (isEyeColor(raw.eyeColor)) config.eyeColor = raw.eyeColor;
  if (isBrowColor(raw.browColor)) config.browColor = raw.browColor;
  if (isLipColor(raw.lipColor)) config.lipColor = raw.lipColor;
  if (isHairColor(raw.hairColor)) config.hairColor = raw.hairColor;
  if (isSkinTone(raw.skinTone)) config.skinTone = raw.skinTone;
  return { ...config, ...readExtras(raw, sex) };
}

/** What is stored in `avatars.creator_config` (the same shape, plain JSON). */
export function serializeCreatorConfig(config: AvatarCreatorConfig): Record<string, unknown> {
  const out: Record<string, unknown> = { schemaVersion: CREATOR_SCHEMA_VERSION, sex: config.sex, updatedAt: config.updatedAt };
  if (config.animation) out.animation = config.animation;
  for (const slot of CLOTH_SLOTS) if (config[slot]) out[slot] = config[slot];
  if (isWingId(config.wings)) out.wings = config.wings;
  if (isFaceFor(config.faceId, config.sex)) out.faceId = config.faceId;
  const face = normalizeFaceValues(config.face);
  if (face) out.face = face;
  if (config.eyeColor) out.eyeColor = config.eyeColor;
  if (config.browColor) out.browColor = config.browColor;
  if (config.lipColor) out.lipColor = config.lipColor;
  if (config.hairColor) out.hairColor = config.hairColor;
  if (config.skinTone) out.skinTone = config.skinTone;
  return { ...out, ...readExtras(config, config.sex) };
}

/** The database allows 20000 bytes (`avatars_creator_config_valid`). */
export const CREATOR_CONFIG_MAX_BYTES = 16000;

export function creatorConfigBytes(config: AvatarCreatorConfig): number {
  return JSON.stringify(serializeCreatorConfig(config)).length;
}

/** Same avatar (sex, animation, clothes, wings, face model and face settings); the time of saving does not count. */
export function creatorConfigsEqual(a: AvatarCreatorConfig, b: AvatarCreatorConfig): boolean {
  return a.sex === b.sex && avatarClip(a) === avatarClip(b) && CLOTH_SLOTS.every((s) => a[s] === b[s]) && a.wings === b.wings && a.faceId === b.faceId && faceLooksEqual(a, b);
}
