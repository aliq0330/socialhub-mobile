import { GAME_CATEGORIES, type GameManifest } from './types.ts';

const ID = /^[a-z][a-z0-9_]{1,30}$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const PLATFORMS = ['ios', 'android', 'web'];

/** Returns the problems of a manifest (empty when valid). Codes, not sentences: they go to logs and tests, not to users. */
export function validateManifest(m: Partial<GameManifest> | null | undefined): string[] {
  const errors: string[] = [];
  if (!m || typeof m !== 'object') return ['manifest_missing'];
  if (typeof m.id !== 'string' || !ID.test(m.id)) errors.push('id_invalid');
  if (typeof m.version !== 'string' || !SEMVER.test(m.version)) errors.push('version_invalid');
  if (!GAME_CATEGORIES.includes(m.category as never)) errors.push('category_invalid');
  if (typeof m.icon !== 'string' || m.icon.length === 0) errors.push('icon_missing');
  const min = m.minPlayers;
  const max = m.maxPlayers;
  if (!Number.isInteger(min) || (min as number) < 1 || (min as number) > 64) errors.push('min_players_invalid');
  if (!Number.isInteger(max) || (max as number) < 1 || (max as number) > 64) errors.push('max_players_invalid');
  if (Number.isInteger(min) && Number.isInteger(max) && (min as number) > (max as number)) errors.push('players_range_invalid');
  if (!Number.isInteger(m.estimatedMinutes) || (m.estimatedMinutes as number) < 1 || (m.estimatedMinutes as number) > 180) errors.push('duration_invalid');
  for (const flag of ['multiplayer', 'teams', 'spectators', 'requiresRealtime', 'requiresVenue', 'hiddenInformation', 'turnBased'] as const) {
    if (typeof m[flag] !== 'boolean') errors.push(`${flag}_invalid`);
  }
  if (m.multiplayer === true && Number.isInteger(max) && (max as number) < 2) errors.push('multiplayer_needs_two');
  if (!Array.isArray(m.platforms) || m.platforms.length === 0 || m.platforms.some((p) => !PLATFORMS.includes(p))) errors.push('platforms_invalid');
  return errors;
}

/** True when the server catalogue row and the client manifest describe the same game (same id, version and seat range). */
export function matchesServer(m: GameManifest, server: { id: string; version: string; minPlayers: number; maxPlayers: number }): boolean {
  return m.id === server.id && m.version === server.version && m.minPlayers === server.minPlayers && m.maxPlayers === server.maxPlayers;
}
