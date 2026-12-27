import { normalizeCreatorConfig } from '../engine/config.ts';
import type { AvatarCreatorConfig } from '../engine/types.ts';

/** Pure state logic of the creator's local store (unit-tested; the zustand store only wires it to AsyncStorage). */
export const MAX_NAME_LENGTH = 40;

export interface CreatorLocalState {
  draft: AvatarCreatorConfig | null;
  saved: AvatarCreatorConfig | null;
  savedAt: string | null;
  name: string;
  /** The account these belong to, `GUEST` without one, null when stored before 2026-12-27. */
  owner: string | null;
}

export const GUEST = 'guest'; // i18n-ignore: technical value

export const EMPTY_CREATOR_LOCAL: CreatorLocalState = { draft: null, saved: null, savedAt: null, name: '', owner: null };

export const cleanName = (name: unknown): string => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) : '');

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whatever was stored (older app, damaged JSON) becomes a valid state. Looks of the old creators come back as their sex. */
export function parseCreatorLocal(input: unknown): CreatorLocalState {
  if (!isRecord(input)) return { ...EMPTY_CREATOR_LOCAL };
  const config = (v: unknown) => (isRecord(v) ? normalizeCreatorConfig(v) : null);
  return {
    draft: config(input.draft),
    saved: config(input.saved),
    savedAt: typeof input.savedAt === 'string' ? input.savedAt : null,
    name: cleanName(input.name),
    owner: typeof input.owner === 'string' ? input.owner : null,
  };
}

/**
 * What the creator opens with on this device, or null when there is nothing for this person: the avatar somebody else left here is
 * never the start of a new account. An avatar saved without an account comes along into the first one. What an older app stored
 * has no owner; it counts, except for an account that has no avatar yet (`fresh`).
 */
export function lookFor(local: CreatorLocalState, owner: string, fresh: boolean): { config: AvatarCreatorConfig; name: string } | null {
  const mine = local.owner === owner || (local.owner === null && !fresh);
  const config = mine ? (local.draft ?? local.saved) : local.owner === GUEST ? local.saved : null;
  return config ? { config, name: local.name } : null;
}
