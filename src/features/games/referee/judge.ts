import { serverGame } from '../games/serverGames.ts';

import { referee, type RefereeOutcome, type StoredMatch } from './core.ts';
import type { RefAction, RefereeContext } from './types.ts';

/** Games whose result comes from the arena server. */
export const isArena = (gameId: unknown): boolean => typeof gameId === 'string' && serverGame(gameId)?.arena === true;

/** Entry of the Edge Function bundle: an untyped database row in, the judged result out. */
export function judge(gameId: unknown, match: unknown, move: { actor: string; action: unknown } | null, ctx: RefereeContext): RefereeOutcome {
  const game = typeof gameId === 'string' ? serverGame(gameId) : null;
  if (!game) return { step: null, error: 'unknown_game' };
  return referee(game, match as StoredMatch, move as { actor: string; action: RefAction } | null, ctx);
}
