import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { useCurrentUserId } from '@/features/account/public';
import { usePaged } from '@/shared/paging';

import type { RacingBoardKey, RacingPeriod } from '../games/racing/room';
import type { SubwayBoardKey } from '../games/subway/room';
import type { TogetherMatch } from '../engine/bond';
import { addLines, askAfter } from '../engine/roomChat';
import type { HistoryEntry, LeaderboardPeriod, LeaderboardScope, RoomMessage } from '../engine/types';
import { gamesService } from '../services';

export const gameKeys = {
  all: ['games'] as const,
  catalog: () => [...gameKeys.all, 'catalog'] as const,
  rooms: (gameId: string | null) => [...gameKeys.all, 'rooms', gameId] as const,
  myRooms: () => [...gameKeys.all, 'my-rooms'] as const,
  invites: () => [...gameKeys.all, 'invites'] as const,
  crew: () => [...gameKeys.all, 'crew'] as const,
  crewGlance: () => [...gameKeys.all, 'crew-glance'] as const,
  crewAvatars: (crewId: string) => [...gameKeys.all, 'crew-avatars', crewId] as const,
  roomFaces: (roomId: string, people: string) => [...gameKeys.all, 'room-faces', roomId, people] as const,
  crewChat: (crewId: string) => [...gameKeys.all, 'crew-chat', crewId] as const,
  friends: () => [...gameKeys.all, 'friends-playing'] as const,
  leaderboard: (gameId: string | null, period: LeaderboardPeriod, scope: LeaderboardScope) => [...gameKeys.all, 'leaderboard', gameId, period, scope] as const,
  history: () => [...gameKeys.all, 'history'] as const,
  stats: (userId: string | null) => [...gameKeys.all, 'stats', userId] as const,
  statsOf: (gameId: string, userId: string | null) => [...gameKeys.all, 'stats-of', gameId, userId] as const,
  matches: (gameId: string, userId: string | null, kind: string) => [...gameKeys.all, 'matches', gameId, userId, kind] as const,
  result: (sessionId: string) => [...gameKeys.all, 'result', sessionId] as const,
  together: (userId: string) => [...gameKeys.all, 'together', userId] as const,
  togetherMatches: (userId: string) => [...gameKeys.all, 'together-matches', userId] as const,
  bondsAfter: (sessionId: string) => [...gameKeys.all, 'bonds-after', sessionId] as const,
  matchWait: () => [...gameKeys.all, 'match-wait'] as const,
  chat: (roomId: string) => [...gameKeys.all, 'chat', roomId] as const,
  talk: (roomId: string) => [...gameKeys.all, 'talk', roomId] as const,
  reward: (sessionId: string) => [...gameKeys.all, 'reward', sessionId] as const,
  chips: (gameId: string) => [...gameKeys.all, 'chips', gameId] as const,
  chipRoom: (roomId: string) => [...gameKeys.all, 'chip-room', roomId] as const,
  chipMatch: (matchId: string) => [...gameKeys.all, 'chip-match', matchId] as const,
  subwayBoard: (b: SubwayBoardKey) => [...gameKeys.all, 'subway-board', b.mode, b.period, b.course, b.level] as const,
  racingBoard: (key: RacingBoardKey, period: RacingPeriod) => [...gameKeys.all, 'racing-board', key.track, key.laps, key.mode, period] as const,
  racingHistory: () => [...gameKeys.all, 'racing-history'] as const,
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
  return useQuery({ queryKey: gameKeys.catalog(), queryFn: async () => unwrap(await gamesService.catalog()), enabled, staleTime: 60_000 });
}

export function useOpenRooms(gameId: string | null) {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.rooms(gameId), queryFn: async () => unwrap(await gamesService.listRooms(gameId)), enabled, refetchInterval: 20_000 });
}

export function useMyRooms() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.myRooms(), queryFn: async () => unwrap(await gamesService.myRooms()), enabled });
}

/** `inView`: false while a page that is still there is not looked at. */
export function useGameInvites(inView = true) {
  const enabled = useSignedIn() && inView;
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
export function useSubwayLeaderboard(board: SubwayBoardKey) {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.subwayBoard(board), queryFn: async () => unwrap(await gamesService.subwayLeaderboard(board)), enabled });
}

/** SocialHub Racing leaderboard of one circuit / laps / mode (server: racing_leaderboard; verified results only). */
export function useRacingLeaderboard(key: RacingBoardKey, period: RacingPeriod) {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.racingBoard(key, period), queryFn: async () => unwrap(await gamesService.racingLeaderboard(key, period)), enabled });
}

/** My last finished SocialHub Racing races (server: racing_history). */
export function useRacingHistory() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.racingHistory(), queryFn: async () => unwrap(await gamesService.racingHistory()), enabled });
}

export function useGameHistory() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.history(), queryFn: async () => unwrap(await gamesService.history()), enabled });
}

/** What the server booked for me for a finished session (null: nothing, e.g. I left early or played alone). The server books it with the results. */
export function useGameReward(sessionId: string | null | undefined) {
  const enabled = useSignedIn() && !!sessionId;
  return useQuery({ queryKey: gameKeys.reward(sessionId ?? ''), queryFn: async () => unwrap(await gamesService.myReward(sessionId!)), enabled, staleTime: Infinity });
}

/** What I and somebody else played together, and our bond. Read again whenever it is opened. */
export function useTogether(userId: string) {
  const enabled = useSignedIn() && userId !== '';
  return useQuery({ queryKey: gameKeys.together(userId), queryFn: async () => unwrap(await gamesService.together(userId)), enabled, staleTime: 0, retry: false });
}

export function useTogetherMatches(userId: string) {
  const enabled = useSignedIn() && userId !== '';
  return usePaged<TogetherMatch>({ queryKey: gameKeys.togetherMatches(userId), load: (offset) => gamesService.togetherMatches(userId, offset), idOf: (m) => m.entry.sessionId, enabled, staleTime: 0 });
}

/** What a match I finished gave me with my friends in it. */
export function useBondsAfter(sessionId: string | null | undefined) {
  const enabled = useSignedIn() && !!sessionId;
  return useQuery({ queryKey: gameKeys.bondsAfter(sessionId ?? ''), queryFn: async () => unwrap(await gamesService.bondsAfter(sessionId!)), enabled, staleTime: Infinity });
}

/** One finished game opened from my history: the row the list put aside, or the same row on the first page of the history. */
export function useHistoryEntry(sessionId: string) {
  const client = useQueryClient();
  const history = useGameHistory();
  const entry = client.getQueryData<HistoryEntry>(gameKeys.result(sessionId)) ?? history.data?.find((h) => h.sessionId === sessionId) ?? null;
  return { entry, isPending: !entry && history.isPending, error: history.error };
}

export function useKeepHistoryEntry() {
  const client = useQueryClient();
  return (entry: HistoryEntry) => client.setQueryData(gameKeys.result(entry.sessionId), entry);
}

export function useMatchWait() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: gameKeys.matchWait(), queryFn: async () => unwrap(await gamesService.matchWait()), enabled, staleTime: 60_000, retry: false });
}

/**
 * The room's chat while its sheet is open. The server sends no text over realtime, so it is asked every few seconds for the lines after the
 * last one here; the lines before are kept (the newest 100).
 * `every`: how often it looks for new lines (ms); false = only when told to (the 3D lobby hears from the others). */
export function useRoomChat(roomId: string, open: boolean, every: number | false = 3000) {
  const enabled = useSignedIn() && open;
  const client = useQueryClient();
  return useQuery({
    queryKey: gameKeys.chat(roomId),
    queryFn: async () => {
      const have = client.getQueryData<RoomMessage[]>(gameKeys.chat(roomId)) ?? [];
      return addLines(have, unwrap(await gamesService.roomChat(roomId, askAfter(have))));
    },
    enabled,
    refetchInterval: every,
  });
}

/** Who reads what I write in a running match; asked while the chat is open, because it changes with the match. */
export function useRoomTalk(roomId: string, open: boolean) {
  const enabled = useSignedIn() && roomId !== '';
  return useQuery({ queryKey: gameKeys.talk(roomId), queryFn: async () => unwrap(await gamesService.roomTalk(roomId)), enabled, retry: false, refetchInterval: open ? 5000 : false });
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
