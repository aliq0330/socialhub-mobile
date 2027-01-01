import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { FRAME_ART, rememberFrame } from '@/core/frames';
import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';

import { economyService, newRequestId } from '../services/economyService';
import type { BoardKind, BoardPeriod, ChatGift } from '../types/economy';

export const economyKeys = {
  all: ['economy'] as const,
  me: (u: string | null) => [...economyKeys.all, 'me', u ?? 'none'] as const,
  career: (u: string | null, g: string) => [...economyKeys.all, 'career', u ?? 'none', g] as const,
  items: (u: string | null, s: string) => [...economyKeys.all, 'items', u ?? 'none', s] as const,
  bag: (u: string | null) => [...economyKeys.all, 'bag', u ?? 'none'] as const,
  offers: (u: string | null, s: string) => [...economyKeys.all, 'offers', u ?? 'none', s] as const,
  missions: (u: string | null, s: string | null) => [...economyKeys.all, 'missions', u ?? 'none', s ?? 'all'] as const,
  achievements: (u: string | null, s: string | null) => [...economyKeys.all, 'achievements', u ?? 'none', s ?? 'all'] as const,
  login: (u: string | null) => [...economyKeys.all, 'login', u ?? 'none'] as const,
  wallet: (u: string | null) => [...economyKeys.all, 'wallet', u ?? 'none'] as const,
  board: (u: string | null, s: string, b: string, p: string) => [...economyKeys.all, 'board', u ?? 'none', s, b, p] as const,
  season: (u: string | null, s: string) => [...economyKeys.all, 'season', u ?? 'none', s] as const,
  gifts: (u: string | null, d: string) => [...economyKeys.all, 'gifts', u ?? 'none', d] as const,
  giftCatalog: ['economy', 'giftCatalog'] as const,
  publicProfile: (id: string) => [...economyKeys.all, 'public', id] as const,
};

/** The signed-in user the economy answers for; `live` = a real account on a configured backend (no demo, no made-up numbers). */
export function useEconomyUser(): { user: string | null; live: boolean } {
  const user = useCurrentUserId();
  return { user, live: !!economyService && !!user && user !== DEMO_USER_ID };
}

function need() {
  if (!economyService) throw new Error('not_configured');
  return economyService;
}

const STALE = 20_000;

export function useEconomyMe() {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.me(user), queryFn: () => need().me(), enabled: live, staleTime: STALE });
}

export function useGameCareer(gameId: string) {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.career(user, gameId), queryFn: () => need().career(gameId), enabled: live, staleTime: STALE });
}

export function useScopeItems(scope: string) {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.items(user, scope), queryFn: () => need().items(scope), enabled: live, staleTime: STALE });
}

/** What I own in all games together. */
export function useMyBag() {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.bag(user), queryFn: () => need().bag(), enabled: live, staleTime: STALE });
}

/** Today's offers of a game's store: the deal of the day and the set in one purchase. */
export function useStoreOffers(scope: string) {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.offers(user, scope), queryFn: () => need().offers(scope), enabled: live, staleTime: STALE });
}

/** The items of several scopes at once (the showcase picks from every game). */
export function useItemsOfScopes(scopes: readonly string[]) {
  const { user, live } = useEconomyUser();
  return useQueries({ queries: scopes.map((s) => ({ queryKey: economyKeys.items(user, s), queryFn: () => need().items(s), enabled: live, staleTime: STALE })) });
}

/** Ids of every item I own in one scope (a stable list for effects); empty while loading or without a backend. */
export function useOwnedScopeItemIds(scope: string): { ids: ReadonlySet<string>; ready: boolean; live: boolean } {
  const { live } = useEconomyUser();
  const q = useScopeItems(scope);
  const ids = new Set((q.data?.items ?? []).filter((i) => i.owned).map((i) => i.id));
  return { ids, ready: !live || !q.isPending, live };
}

export function useMissionList(scope: string | null) {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.missions(user, scope), queryFn: () => need().missions(scope), enabled: live, staleTime: STALE });
}

/** Finished missions that wait to be taken, by game: a few numbers instead of every mission of every game. */
export function useMissionsWaiting() {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: [...economyKeys.missions(user, null), 'waiting'], queryFn: () => need().missionsWaiting(), enabled: live, staleTime: STALE });
}

export function useAchievementProgress(scope: string | null) {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.achievements(user, scope), queryFn: () => need().achievements(scope), enabled: live, staleTime: STALE });
}

export function useDailyLogin() {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.login(user), queryFn: () => need().dailyLogin(), enabled: live, staleTime: STALE });
}

export function useWalletHistory() {
  const { user, live } = useEconomyUser();
  return useInfiniteQuery({
    queryKey: economyKeys.wallet(user),
    queryFn: ({ pageParam }) => need().wallet(30, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.nextBefore,
    enabled: live,
    staleTime: STALE,
  });
}

/** Boards are paged by offset: page after page (the server caps a page at 100 and ranks only gameplay numbers). */
export function useLeaderboard(scope: string, board: BoardKind, period: BoardPeriod) {
  const { user, live } = useEconomyUser();
  const PAGE = 25;
  return useInfiniteQuery({
    queryKey: economyKeys.board(user, scope, board, period),
    queryFn: ({ pageParam }) => need().leaderboard(scope, board, period, PAGE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.entries.length === PAGE ? all.length * PAGE : undefined),
    enabled: live,
    staleTime: STALE,
  });
}

export function useSeason(scope: string) {
  const { user, live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.season(user, scope), queryFn: () => need().season(scope), enabled: live, staleTime: 60_000 });
}

export function useGiftCatalog() {
  const { live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.giftCatalog, queryFn: () => need().giftCatalog(), enabled: live, staleTime: 5 * 60_000 });
}

export function useGiftHistory(direction: 'all' | 'sent' | 'received') {
  const { user, live } = useEconomyUser();
  return useInfiniteQuery({
    queryKey: economyKeys.gifts(user, direction),
    queryFn: ({ pageParam }) => need().giftHistory(direction, 20, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
    enabled: live,
    staleTime: STALE,
  });
}

/** The economy view of someone's profile (null = not visible to me). */
export function usePublicEconomy(userId: string) {
  const { live } = useEconomyUser();
  return useQuery({ queryKey: economyKeys.publicProfile(userId), queryFn: () => need().publicProfile(userId), enabled: live, staleTime: 60_000 });
}

/** What a finished game session paid me (null while nothing is booked); drives the reward feedback. */
export function useSessionReward(sessionId: string | null | undefined) {
  const { user, live } = useEconomyUser();
  return useQuery({
    queryKey: [...economyKeys.all, 'reward', user ?? 'none', sessionId ?? 'none'] as const,
    queryFn: () => need().reward(sessionId as string),
    enabled: live && !!sessionId,
    staleTime: Infinity,
  });
}

/** Everything an action changes is read again from the server (never patched on the phone). */
function useRefresh() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: economyKeys.all }).then(() => qc.invalidateQueries({ queryKey: ['rewards'] })), [qc]);
}

/** For other modules: call after something that may have earned rewards (a game finished, a race completed). */
export function useRefreshEconomy(): () => void {
  const refresh = useRefresh();
  return useCallback(() => void refresh(), [refresh]);
}

/**
 * Buy an item. The request id is created once per item and kept until the server answers, so a retry after a lost answer is a replay
 * on the server (no second charge); it is renewed after a final answer.
 */
export function usePurchase() {
  const refresh = useRefresh();
  const pending = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: async (what: string | { itemId: string; expected: number }) => {
      const { itemId, expected } = typeof what === 'string' ? { itemId: what, expected: undefined } : what;
      const id = pending.current.get(itemId) ?? newRequestId();
      pending.current.set(itemId, id);
      const r = await need().purchase(itemId, id, expected);
      if (r.ok || (r.error.code !== 'network' && r.error.code !== 'unknown')) pending.current.delete(itemId);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.value;
    },
    onSettled: () => void refresh(),
  });
}

/** Buys the missing pieces of a game's set at the price on the screen; the same safety against paying twice as `usePurchase`. */
export function usePurchaseSet() {
  const refresh = useRefresh();
  const pending = useRef<string | null>(null);
  return useMutation({
    mutationFn: async (v: { scope: string; expected: number }) => {
      pending.current ??= newRequestId();
      const r = await need().purchaseSet(v.scope, pending.current, v.expected);
      if (r.ok || (r.error.code !== 'network' && r.error.code !== 'unknown')) pending.current = null;
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.value;
    },
    onSettled: () => void refresh(),
  });
}

export function useEquip() {
  const refresh = useRefresh();
  const { user } = useEconomyUser();
  return useMutation({
    mutationFn: async (v: { itemId: string; scope: string | null }) => {
      const r = await need().equip(v.itemId, v.scope);
      if (!r.ok) throw new Error(r.error.message);
      if (user && FRAME_ART[v.itemId]) rememberFrame(user, v.itemId);
    },
    onSettled: () => void refresh(),
  });
}

export function useUnequip() {
  const refresh = useRefresh();
  const { user } = useEconomyUser();
  return useMutation({
    mutationFn: async (v: { scope: string; slot: string }) => {
      const r = await need().unequip(v.scope, v.slot);
      if (!r.ok) throw new Error(r.error.message);
      if (user && v.scope === 'global' && v.slot === 'frame') rememberFrame(user, null);
    },
    onSettled: () => void refresh(),
  });
}

export function useClaimMission() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (missionId: string) => {
      const r = await need().claimMission(missionId);
      if (!r.ok) throw new Error(r.error.message);
      return r.value;
    },
    onSettled: () => void refresh(),
  });
}

export function useClaimLogin() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async () => {
      const r = await need().claimLogin();
      if (!r.ok) throw new Error(r.error.message);
      return r.value;
    },
    onSettled: () => void refresh(),
  });
}

export function useSendGift() {
  const refresh = useRefresh();
  const pending = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: async (v: { recipient: string; giftId: string; note: string | null }) => {
      const key = `${v.recipient}:${v.giftId}:${v.note ?? ''}`;
      const id = pending.current.get(key) ?? newRequestId();
      pending.current.set(key, id);
      const r = await need().sendGift(v.recipient, v.giftId, id, v.note);
      if (r.ok || (r.error.code !== 'network' && r.error.code !== 'unknown')) pending.current.delete(key);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.value;
    },
    onSettled: () => void refresh(),
  });
}

/** A gift with a card in a chat. The same tap after a lost answer is the same gift: it is paid once. */
/** Sends rows of gifts in a game room (`kit/talk/combo.ts` holds the row); `done` reads the purse again. */
export function useRoomGifts(roomId: string | null) {
  const refresh = useRefresh();
  const send = useCallback(async (recipient: string, giftId: string, total: number, requestId: string) => {
    if (!economyService || !roomId) return { ok: false as const, error: { code: 'not_configured', message: '' } };
    return economyService.sendGiftInRoom(roomId, recipient, giftId, total, requestId);
  }, [roomId]);
  const done = useCallback(() => { void refresh(); }, [refresh]);
  return { send, done };
}

export function useSendChatGift(conversationId: string) {
  const refresh = useRefresh();
  const pending = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: async (v: { recipient: string; giftId: string; note: string | null; words: string }) => {
      const key = `${v.recipient}:${v.giftId}:${v.note ?? ''}`;
      const id = pending.current.get(key) ?? newRequestId();
      pending.current.set(key, id);
      const r = await need().sendGiftInChat(conversationId, v.recipient, v.giftId, id, v.note, v.words);
      if (r.ok || (r.error.code !== 'network' && r.error.code !== 'unknown')) pending.current.delete(key);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.value;
    },
    onSettled: () => void refresh(),
  });
}

/** The gift of a message; `version` rises when it was opened. */
export function useChatGift(messageId: string, version: number) {
  const { user, live } = useEconomyUser();
  return useQuery({
    queryKey: [...economyKeys.all, 'chatGift', user ?? 'none', messageId, version], queryFn: () => need().chatGift(messageId), enabled: live, staleTime: 5 * 60_000, retry: 1,
    placeholderData: (before: ChatGift | undefined) => before,
  });
}

export function useAcceptGift() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (v: { senderId: string; giftRequestId: string }) => {
      const r = await need().acceptGift(v.senderId, v.giftRequestId);
      if (!r.ok) throw new Error(r.error.message);
    },
    onSettled: () => void refresh(),
  });
}

export function useSetShowcase() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (items: string[]) => {
      const r = await need().setShowcase(items);
      if (!r.ok) throw new Error(r.error.message);
    },
    onSettled: () => void refresh(),
  });
}
