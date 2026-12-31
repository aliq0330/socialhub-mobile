import { useQuery } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';
import { usePaged } from '@/shared/paging';

import type { HistoryEntry } from '../engine/types';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gamesService } from '../services';
import type { MatchKind } from './engine';

/** Statistics are read again whenever they are opened: a match may have ended, or somebody changed who may see theirs. `userId` null: mine. */
export function useGameStats(userId: string | null) {
  const enabled = useCurrentUserId() !== null;
  return useQuery({ queryKey: gameKeys.stats(userId), queryFn: async () => unwrap(await gamesService.stats(userId)), enabled, staleTime: 0 });
}

export function useGameStatsOf(gameId: string, userId: string | null) {
  const enabled = useCurrentUserId() !== null && gameId !== '';
  return useQuery({ queryKey: gameKeys.statsOf(gameId, userId), queryFn: async () => unwrap(await gamesService.statsOf(gameId, userId)), enabled, staleTime: 0 });
}

export function useMatches(gameId: string, userId: string | null, kind: MatchKind, enabled: boolean) {
  return usePaged<HistoryEntry, string>({
    queryKey: gameKeys.matches(gameId, userId, kind), load: (before) => gamesService.matches({ gameId, userId, kind }, before), idOf: (m) => m.sessionId, enabled, staleTime: 0,
  });
}
