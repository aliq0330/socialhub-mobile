import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getActiveLanguage } from '@/core/i18n';

import { clockOffset, msLeft } from '../../engine/sync';
import type { GameAction } from '../../engine/types';
import { gameKeys, unwrap } from '../../hooks/gameQueries';
import { newActionId } from '../../services';
import { picksFor } from '../engine/kinds';
import { newerPicture, type ChatCard, type ChatPicture } from '../engine/wire';
import { chatGames } from '../service';

export const chatGameKeys = {
  all: [...gameKeys.all, 'in-chat'] as const,
  board: (conversationId: string) => [...chatGameKeys.all, 'board', conversationId] as const,
  card: (messageId: string) => [...chatGameKeys.all, 'card', messageId] as const,
  picture: (messageId: string) => [...chatGameKeys.all, 'picture', messageId] as const,
  sheets: (messageId: string) => [...chatGameKeys.all, 'sheets', messageId] as const,
  tape: (messageId: string, userId: string) => [...chatGameKeys.all, 'tape', messageId, userId] as const,
};

function need() {
  if (!chatGames) throw new Error('not_configured');
  return chatGames;
}

/** What waits for me in this chat, the score between us, the winners of the week. */
export const useChatBoard = (conversationId: string) =>
  useQuery({ queryKey: chatGameKeys.board(conversationId), queryFn: async () => unwrap(await need().board(conversationId)), enabled: chatGames !== null, staleTime: 30_000, retry: false });

const keepCard = (client: QueryClient, card: ChatCard) =>
  client.setQueriesData<ChatCard>({ queryKey: chatGameKeys.card(card.messageId) }, (before) => (before && before.version > card.version ? before : card));

/** The card of one game. Every change raises `version` (it comes with the message), and the card is asked again; the old one stays on the screen meanwhile. */
export function useChatCard(messageId: string, version: number) {
  const client = useQueryClient();
  const q = useQuery({
    queryKey: [...chatGameKeys.card(messageId), version],
    queryFn: async () => unwrap(await need().card(messageId)),
    enabled: chatGames !== null,
    placeholderData: (before: ChatCard | undefined) => before,
    staleTime: 60_000,
    retry: 1,
  });
  const first = useRef(version);
  useEffect(() => {
    if (first.current === version) return;
    first.current = version;
    void client.invalidateQueries({ queryKey: chatGameKeys.picture(messageId) });
    void client.invalidateQueries({ queryKey: [...chatGameKeys.all, 'board'] });
  }, [client, messageId, version]);
  return q;
}

/** Starts a game in a chat; a second tap after a lost answer repeats the same one. */
export function useStartChatGame(conversationId: string) {
  const client = useQueryClient();
  const ids = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: async (v: { gameId: string; words: string; topic?: string | null }) => {
      const id = ids.current.get(v.gameId) ?? newActionId();
      ids.current.set(v.gameId, id);
      const r = await need().create(conversationId, v.gameId, v.words, id, picksFor(v.gameId, getActiveLanguage(), v.topic ?? null));
      if (r.ok || r.error.code !== 'network') ids.current.delete(v.gameId);
      return unwrap(r);
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: chatGameKeys.board(conversationId) }),
  });
}

/** Taking the free place, giving up, a nudge. */
export function useCardAction(what: 'join' | 'resign' | 'nudge') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (messageId: string) => unwrap(await need()[what](messageId)),
    onSuccess: (card) => {
      keepCard(client, card);
      void client.invalidateQueries({ queryKey: chatGameKeys.picture(card.messageId) });
    },
  });
}

/** Everybody's words of İsim Şehir, once the game is over. */
export const useChatSheets = (messageId: string, on: boolean) =>
  useQuery({ queryKey: chatGameKeys.sheets(messageId), queryFn: async () => unwrap(await need().sheets(messageId)), enabled: chatGames !== null && on, staleTime: Infinity, retry: 1 });

export const useTape = (messageId: string, userId: string | null) =>
  useQuery({ queryKey: chatGameKeys.tape(messageId, userId ?? ''), queryFn: async () => unwrap(await need().tape(messageId, userId!)), enabled: chatGames !== null && userId !== null, staleTime: Infinity, retry: 1 });

export interface ChatMatch {
  picture: ChatPicture | null;
  error: string | null;
  /** Device clock minus server clock, ms. */
  offset: number;
  pending: boolean;
  /** The first deal of my round (the clock starts with it). */
  begin(): Promise<string | null>;
  act(action: GameAction): Promise<string | null>;
  refresh(): void;
}

/** One game of a chat while it is on the screen: my moves go to the referee, the other one's come with the message below and, to be safe, every few seconds. */
export function useChatMatch(messageId: string): ChatMatch {
  const client = useQueryClient();
  const key = chatGameKeys.picture(messageId);
  const [offset, setOffset] = useState(0);
  const [pending, setPending] = useState(false);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const sent = Date.now();
      const next = unwrap(await need().picture(messageId));
      setOffset(clockOffset(next.card.serverNow, sent, Date.now()));
      return newerPicture(next, client.getQueryData<ChatPicture>(key));
    },
    enabled: chatGames !== null,
    staleTime: 0,
    retry: 1,
    refetchInterval: (query) => {
      const d = query.state.data;
      return d && d.card.kind === 'turn' && d.card.status === 'playing' && !d.card.canPlay ? (d.card.gameId === 'sketch' ? 30_000 : 6000) : false;
    },
  });
  const judge = useCallback(async (move: { actionId: string; action: GameAction } | null): Promise<string | null> => {
    const r = await need().judge(messageId, move);
    if (!r.ok) return r.error.code;
    if (r.value.picture) {
      client.setQueryData<ChatPicture>(chatGameKeys.picture(messageId), (before) => newerPicture(r.value.picture!, before));
      keepCard(client, r.value.picture.card);
      if (r.value.picture.card.status !== 'playing' || !r.value.picture.card.canPlay) void client.invalidateQueries({ queryKey: chatGameKeys.board(r.value.picture.card.conversationId) });
    }
    return r.value.error;
  }, [client, messageId]);
  const busy = useCallback(async (run: () => Promise<string | null>) => {
    setPending(true);
    try { return await run(); } finally { if (here.current) setPending(false); }
  }, []);

  // The clock of my own round: nobody but this phone tells the referee that a time is up.
  const play = q.data?.play;
  const overdue = q.data?.card.kind === 'solo' && play && !play.done ? play.deadline : null;
  const version = play?.version ?? 0;
  useEffect(() => {
    if (!overdue) return;
    let id: ReturnType<typeof setTimeout>;
    const tick = async () => {
      await judge(null);
      if (here.current) id = setTimeout(() => void tick(), 2500);
    };
    id = setTimeout(() => void tick(), (msLeft(overdue, offset, Date.now()) ?? 0) + 150);
    return () => clearTimeout(id);
  }, [overdue, version, offset, judge]);

  return {
    picture: q.data ?? null, error: q.error instanceof Error ? q.error.message : null, offset, pending,
    begin: useCallback(() => busy(() => judge(null)), [busy, judge]),
    act: useCallback((action: GameAction) => busy(() => judge({ actionId: newActionId(), action })), [busy, judge]),
    refresh: () => void q.refetch(),
  };
}
