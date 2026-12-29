import type { FeatureSwitches, GameSwitchState } from '../types/index.ts';

/** Nobody can close these: without them nobody could sign in and open anything again. The server refuses it as well (`admin_set_feature`). */
export const ALWAYS_ON: readonly string[] = ['account', 'moderation'];

export const GAME_STATES: readonly GameSwitchState[] = ['on', 'staff', 'off'];
/** Longest sentence the closed page can show; the server cuts there too. */
export const NOTE_MAX = 200;

export const gameState = (s: FeatureSwitches, gameId: string): GameSwitchState => s.games[gameId] ?? 'on';

/** The module whose switch closes `id` although its own is on. `dependents` lists everything that needs a module. */
export function closedBy(s: FeatureSwitches, id: string, dependents: (id: string) => readonly string[]): string | null {
  return s.disabled.find((off) => off !== id && dependents(off).includes(id)) ?? null;
}

/** How many of these games are not open to everybody. */
export const closedGames = (s: FeatureSwitches, ids: readonly string[]): number => ids.filter((id) => gameState(s, id) !== 'on').length;
