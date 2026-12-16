import { normalizeCreatorConfig } from '../engine/config.ts';
import type { AvatarCreatorConfig } from '../engine/types.ts';

/** Pure state logic of the creator's local store (unit-tested; the zustand store only wires it to AsyncStorage). */
export const MAX_NAME_LENGTH = 40;

export interface CreatorLocalState {
  draft: AvatarCreatorConfig | null;
  saved: AvatarCreatorConfig | null;
  savedAt: string | null;
  name: string;
}

export const EMPTY_CREATOR_LOCAL: CreatorLocalState = { draft: null, saved: null, savedAt: null, name: '' };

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
  };
}
