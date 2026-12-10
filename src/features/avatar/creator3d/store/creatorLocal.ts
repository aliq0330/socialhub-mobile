import type { OrbitState } from '../engine/camera.ts';
import { clampOrbit } from '../engine/camera.ts';
import { normalizeCreatorConfig } from '../engine/config.ts';
import type { AvatarCreatorConfig } from '../engine/types.ts';

/** Pure state logic of the creator's local store (unit-tested; the zustand store only wires it to AsyncStorage). */
export const MAX_FAVOURITES = 5;
export const MAX_NAME_LENGTH = 40;

export interface CreatorFavourite {
  id: string;
  name: string;
  savedAt: string;
  config: AvatarCreatorConfig;
}

export interface CreatorLocalState {
  draft: AvatarCreatorConfig | null;
  saved: AvatarCreatorConfig | null;
  savedAt: string | null;
  name: string;
  favourites: CreatorFavourite[];
  savedView: OrbitState | null;
}

export const EMPTY_CREATOR_LOCAL: CreatorLocalState = { draft: null, saved: null, savedAt: null, name: '', favourites: [], savedView: null };

export const cleanName = (name: unknown): string => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) : '');

/** `null` when the list is full. */
export function addFavourite(state: CreatorLocalState, config: AvatarCreatorConfig, name: string, at: string): Pick<CreatorLocalState, 'favourites'> | null {
  if (state.favourites.length >= MAX_FAVOURITES) return null;
  const id = `fav_${Date.parse(at) || 0}_${state.favourites.length}`;
  return { favourites: [...state.favourites, { id, name: cleanName(name), savedAt: at, config }] };
}

export function removeFavourite(state: CreatorLocalState, id: string): Pick<CreatorLocalState, 'favourites'> {
  return { favourites: state.favourites.filter((f) => f.id !== id) };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whatever was stored (older app, damaged JSON) becomes a valid state. */
export function parseCreatorLocal(input: unknown): CreatorLocalState {
  if (!isRecord(input)) return { ...EMPTY_CREATOR_LOCAL };
  const config = (v: unknown) => (isRecord(v) ? normalizeCreatorConfig(v) : null);
  const favourites: CreatorFavourite[] = [];
  if (Array.isArray(input.favourites)) {
    for (const f of input.favourites.slice(0, MAX_FAVOURITES)) {
      if (!isRecord(f) || typeof f.id !== 'string' || !isRecord(f.config)) continue;
      favourites.push({ id: f.id, name: cleanName(f.name), savedAt: typeof f.savedAt === 'string' ? f.savedAt : '', config: normalizeCreatorConfig(f.config) });
    }
  }
  const view = input.savedView;
  const savedView =
    isRecord(view) && typeof view.yaw === 'number' && typeof view.pitch === 'number' && typeof view.zoom === 'number' ? clampOrbit({ yaw: view.yaw, pitch: view.pitch, zoom: view.zoom }) : null;
  return {
    draft: config(input.draft),
    saved: config(input.saved),
    savedAt: typeof input.savedAt === 'string' ? input.savedAt : null,
    name: cleanName(input.name),
    favourites,
    savedView,
  };
}
