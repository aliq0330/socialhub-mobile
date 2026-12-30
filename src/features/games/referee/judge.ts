import { chatReferee, type ChatMatch, type ChatOutcome } from '../chat/engine/judge.ts';
import { chatGame } from '../chat/engine/kinds.ts';
import { chatEngine } from '../games/chatEngines.ts';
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

/** The same for a game in a chat (docs/CHAT-GAMES.md). */
export function judgeChat(gameId: unknown, match: unknown, move: { actor: string; action: unknown } | null, ctx: RefereeContext): ChatOutcome {
  const id = typeof gameId === 'string' ? gameId : '';
  const game = chatGame(id) ? chatEngine(id) : null;
  if (!game || game.arena) return { step: null, error: 'unknown_game', waiting: [] };
  return chatReferee(game, match as ChatMatch, move as { actor: string; action: RefAction } | null, ctx);
}
