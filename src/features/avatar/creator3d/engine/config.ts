import { avatarClip, isAvatarClip } from './animations.ts';
import { isClothFor } from './clothes.ts';
import { CREATOR_SCHEMA_VERSION, SEXES, type AvatarCreatorConfig, type Sex } from './types.ts';

/** Standing height in centimetres (fixed: the models are made 1.9 m and scaled to these). */
export const AVATAR_HEIGHT_CM: Readonly<Record<Sex, number>> = { male: 178, female: 166 };

export function createDefaultCreatorConfig(sex: Sex, now: string = new Date(0).toISOString()): AvatarCreatorConfig {
  return { schemaVersion: CREATOR_SCHEMA_VERSION, sex, updatedAt: now };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Tolerant reader: anything stored (older or newer versions, hand-edited JSON) becomes a valid config. A look saved by the old
 * creator keeps only its sex; everything else of it is gone with the old models. A garment that does not fit the body is dropped.
 */
export function normalizeCreatorConfig(input: unknown): AvatarCreatorConfig {
  const raw = isRecord(input) ? input : {};
  const sex: Sex = SEXES.includes(raw.sex as Sex) ? (raw.sex as Sex) : 'male';
  const config = createDefaultCreatorConfig(sex, typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined);
  if (isAvatarClip(raw.animation)) config.animation = raw.animation;
  if (isClothFor(raw.top, sex)) config.top = raw.top;
  return config;
}

/** What is stored in `avatars.creator_config` (the same shape, plain JSON). */
export function serializeCreatorConfig(config: AvatarCreatorConfig): Record<string, unknown> {
  const out: Record<string, unknown> = { schemaVersion: CREATOR_SCHEMA_VERSION, sex: config.sex, updatedAt: config.updatedAt };
  if (config.animation) out.animation = config.animation;
  if (config.top) out.top = config.top;
  return out;
}

/** The database allows 20000 bytes (`avatars_creator_config_valid`). */
export const CREATOR_CONFIG_MAX_BYTES = 16000;

export function creatorConfigBytes(config: AvatarCreatorConfig): number {
  return JSON.stringify(serializeCreatorConfig(config)).length;
}

/** Same avatar (sex, animation and clothes); the time of saving does not count. */
export function creatorConfigsEqual(a: AvatarCreatorConfig, b: AvatarCreatorConfig): boolean {
  return a.sex === b.sex && avatarClip(a) === avatarClip(b) && a.top === b.top;
}
