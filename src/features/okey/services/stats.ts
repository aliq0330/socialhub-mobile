import { useQuery } from '@tanstack/react-query';

import { getSupabase, supabase } from '@/services/supabase/client';

import type { OkeyStatRow } from './totals.ts';

export { totals } from './totals.ts';
export type { OkeyStatRow } from './totals.ts';

export interface OkeyHistoryPlayer { seat: number; userId: string | null; name: string; isBot: boolean; botLevel: string | null; tookOver: boolean; score: number; won: boolean }
export interface OkeyHistoryGame {
  id: string; mode: 'classic' | 'e101'; team: boolean; fold: boolean; assisted: boolean; hands: number; comboKey: string; withBots: boolean; complete: boolean;
  scores: number[]; winners: number[]; endedAt: string; players: OkeyHistoryPlayer[] | null;
}

const enabled = supabase !== null;

/** My own Okey numbers per table kind (own rows only; the table is protected by RLS). Separate from XP and every other game. */
export function useOkeyStats(userId: string | null) {
  return useQuery({
    queryKey: ['okey', 'stats', userId],
    enabled: enabled && userId !== null,
    staleTime: 30_000,
    queryFn: async (): Promise<OkeyStatRow[]> => {
      const { data, error } = await getSupabase().rpc('okey_my_stats');
      if (error) throw new Error(error.message);
      return (data ?? []) as OkeyStatRow[];
    },
  });
}

/** My last finished games with all four players' names. */
export function useOkeyHistory(userId: string | null, limit = 10) {
  return useQuery({
    queryKey: ['okey', 'history', userId, limit],
    enabled: enabled && userId !== null,
    staleTime: 30_000,
    queryFn: async (): Promise<OkeyHistoryGame[]> => {
      const { data, error } = await getSupabase().rpc('okey_my_history', { p_limit: limit, p_before: null });
      if (error) throw new Error(error.message);
      return (data ?? []) as OkeyHistoryGame[];
    },
  });
}
