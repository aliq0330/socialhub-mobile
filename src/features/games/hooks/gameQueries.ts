import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { useCurrentUserId } from '@/features/account/public';

import type { SubwayMode, SubwayPeriod } from '../engine/subway';
import type { LeaderboardPeriod, LeaderboardScope } from '../engine/types';
import { gamesService } from '../services';

export const gameKeys = {
  all: ['games'] as const,
  catalog: () => [...gameKeys.all, 'catalog'] as const,
  rooms: (gameId: string | null) => [...gameKeys.all, 'rooms', gameId] as const,
  myRooms: () => [...gameKeys.all, 'my-rooms'] as const,
  invites: () => [...gameKeys.all, 'invites'] as const,
  friends: () => [...gameKeys.all, 'friends-playing'] as const,
  leaderboard: (gameId: string | null, period: LeaderboardPeriod, scope: LeaderboardScope) => [...gameKeys.all, 'leaderboard', gameId, period, scope] as const,
  history: () => [...gameKeys.all, 'history'] as const,
  subwayBoard: (mode: SubwayMode, period: SubwayPeriod) => [...gameKeys.all, 'subway-board', mode, period] as const,
};

type Result<T> = { ok: true; value: T } | { ok: false; error: { message: string } };

export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function useSignedIn() {
  return useCurrentUserId() !== null;
}

export function useGameCatalog() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.catalog(), queryFn: async () => unwrap(await gamesService.catalog()), enabled, staleTime: 30_000 });
}

export function useOpenRooms(gameId: string | null) {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.rooms(gameId), queryFn: async () => unwrap(await gamesService.listRooms(gameId)), enabled, refetchInterval: 20_000 });
}

export function useMyRooms() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.myRooms(), queryFn: async () => unwrap(await gamesService.myRooms()), enabled });
}

export function useGameInvites() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.invites(), queryFn: async () => unwrap(await gamesService.myInvites()), enabled, refetchInterval: 30_000 });
}

export function useFriendsPlaying() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.friends(), queryFn: async () => unwrap(await gamesService.friendsPlaying()), enabled, refetchInterval: 30_000 });
}

export function useLeaderboard(gameId: string | null, period: LeaderboardPeriod, scope: LeaderboardScope) {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.leaderboard(gameId, period, scope), queryFn: async () => unwrap(await gamesService.leaderboard(gameId, period, scope)), enabled });
}

/** Subway leaderboard: best verified time per user in the period (server: subway_leaderboard). */
export function useSubwayLeaderboard(mode: SubwayMode, period: SubwayPeriod) {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.subwayBoard(mode, period), queryFn: async () => unwrap(await gamesService.subwayLeaderboard(mode, period)), enabled });
}

export function useGameHistory() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.history(), queryFn: async () => unwrap(await gamesService.history()), enabled });
}

/** Runs one service call (throws its message on failure) and refreshes the game lists afterwards. */
export function useGameAction() {
  const client = useQueryClient();
  const [isPending, setPending] = useState(false);
  const run = useCallback(
    async <T,>(call: () => Promise<Result<T>>): Promise<T> => {
      setPending(true);
      try {
        return unwrap(await call());
      } finally {
        setPending(false);
        void client.invalidateQueries({ queryKey: gameKeys.all });
      }
    },
    [client],
  );
  return { run, isPending };
}
