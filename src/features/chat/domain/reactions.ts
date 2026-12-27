import type { ReactionSummary } from '../types/index.ts';
import { REACTION_STICKERS } from './stickers.ts';

/** What the heart button and a double tap give. */
export const LIKE_EMOJI = '❤️';

/** The reactions the product offers: the first fifteen of Catpa's stickers. The server accepts only these. */
export const REACTION_EMOJIS: readonly string[] = REACTION_STICKERS.map((s) => s.emoji);

export function isAllowedReaction(emoji: string): boolean {
  return REACTION_EMOJIS.includes(emoji);
}

/** Applies my own toggle to a summary list (optimistic update). A user has at most one of each emoji. */
export function toggleMine(list: ReactionSummary[], emoji: string): ReactionSummary[] {
  const found = list.find((r) => r.emoji === emoji);
  if (!found) return [...list, { emoji, count: 1, mine: true }];
  if (found.mine) {
    const count = found.count - 1;
    return count <= 0 ? list.filter((r) => r.emoji !== emoji) : list.map((r) => (r.emoji === emoji ? { ...r, count, mine: false } : r));
  }
  return list.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r));
}

/** Keeps the product's emoji order so chips do not jump around between renders. */
export function sortReactions(list: ReactionSummary[]): ReactionSummary[] {
  const order = (e: string) => {
    const i = REACTION_EMOJIS.indexOf(e);
    return i < 0 ? 99 : i;
  };
  return [...list].sort((a, b) => order(a.emoji) - order(b.emoji));
}

/**
 * Applies someone else's reaction event to a summary list (the realtime event carries only the delta).
 * `mine` is untouched: my own toggles are applied by `toggleMine` and the event for them is skipped by the caller.
 */
export function applyReactionDelta(list: ReactionSummary[], emoji: string, added: boolean): ReactionSummary[] {
  const found = list.find((r) => r.emoji === emoji);
  if (added) return found ? list.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1 } : r)) : [...list, { emoji, count: 1, mine: false }];
  if (!found) return list;
  return found.count <= 1 && !found.mine ? list.filter((r) => r.emoji !== emoji) : list.map((r) => (r.emoji === emoji ? { ...r, count: Math.max(0, r.count - 1) } : r)).filter((r) => r.count > 0);
}
