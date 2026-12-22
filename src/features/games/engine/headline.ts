import type { Outcome } from './types';

/**
 * Who a result page names: nobody for a draw, me alone or with my side, the one winner, or the winning side. Pure; the outcomes are the
 * server's (`game_results`), so a side that won together never reads as a draw.
 */
export type Headline = { kind: 'draw' } | { kind: 'me' } | { kind: 'won'; ids: string[] } | { kind: 'none' };

export function headline(results: readonly { userId: string; outcome: Outcome }[], me: string | null): Headline {
  const won = results.filter((r) => r.outcome === 'win').map((r) => r.userId);
  if (me !== null && won.includes(me)) return { kind: 'me' };
  if (won.length > 0) return { kind: 'won', ids: won };
  return results.some((r) => r.outcome === 'draw') ? { kind: 'draw' } : { kind: 'none' };
}
