import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { accountKeys, useCurrentUserId } from '@/features/account/public';
import { usePaged } from '@/shared/paging';
import type { ServiceError, ServiceResult } from '@/shared/utils';

import type { RequestDirection } from '../types';
import { socialServices } from '../services';
import { cleanSearchTerm } from '../services/socialServices';
import { translate } from '../../../core/i18n/translate.ts';

export class SocialFailure extends Error {
  readonly code: string;
  constructor(error: ServiceError) {
    super(error.message);
    this.name = 'SocialFailure'; // i18n-ignore: error class name, never shown
    this.code = error.code;
  }
}

async function unwrap<T>(promise: Promise<ServiceResult<T>>): Promise<T> {
  const result = await promise;
  if (!result.ok) throw new SocialFailure(result.error);
  return result.value;
}

export const friendKeys = {
  all: ['friends'] as const,
  list: (me: string) => ['friends', 'list', me] as const,
  requests: (me: string, d: RequestDirection) => ['friends', 'requests', me, d] as const,
  blocked: (me: string) => ['friends', 'blocked', me] as const,
  search: (me: string, term: string) => ['friends', 'search', me, term] as const,
  relationship: (me: string, other: string) => ['friends', 'relationship', me, other] as const,
  count: (me: string, other: string) => ['friends', 'count', me, other] as const,
};

/** Reads need a signed-in user (the demo id counts). The id is also part of every key, so accounts never share cache. */
function useMe(): string | null {
  return useCurrentUserId();
}

const personId = (p: { userId: string }) => p.userId;

/** My friends a page at a time (`LoadMore`), online ones first. The server searches, so hand it a settled text (`useSettled`). */
export function useFriends(search = '') {
  const me = useMe();
  const term = search.trim();
  return usePaged({ queryKey: [...friendKeys.list(me ?? 'none'), term], load: (at) => socialServices.friendship.friendsPage(at, term), idOf: personId, enabled: me !== null });
}

/** Which of these people are my friends, and whether they are online. */
export function useFriendsAmong(userIds: readonly string[]) {
  const me = useMe();
  const ids = [...new Set(userIds)].sort();
  return useQuery({
    queryKey: [...friendKeys.all, 'among', me ?? 'none', ids],
    queryFn: () => unwrap(socialServices.friendship.friendsAmong(ids)),
    enabled: me !== null && ids.length > 0,
    placeholderData: keepPreviousData,
  });
}

/** How many friends, online friends, waiting requests, blocked and muted people: numbers only. */
export function useFriendsSummary() {
  const me = useMe();
  return useQuery({ queryKey: [...friendKeys.all, 'summary', me ?? 'none'], queryFn: () => unwrap(socialServices.friendship.summary()), enabled: me !== null });
}

/** Whether I have a friend, or asked somebody to be one; null while that is not known. */
export function useHasFriend(): boolean | null {
  const summary = useFriendsSummary().data;
  const sent = useFriendRequests('outgoing').data;
  if (summary && summary.friends > 0) return true;
  return summary && sent ? sent.length > 0 : null;
}

export function useFriendRequests(direction: RequestDirection) {
  const me = useMe();
  return usePaged({ queryKey: friendKeys.requests(me ?? 'none', direction), load: (at) => socialServices.friendship.requestsPage(direction, at), idOf: personId, enabled: me !== null });
}

/** The open requests of these people to me: for the buttons on a notification. */
export function useRequestsFrom(userIds: readonly string[]) {
  const me = useMe();
  const ids = [...new Set(userIds)].sort();
  return useQuery({
    queryKey: [...friendKeys.all, 'requestsFrom', me ?? 'none', ids],
    queryFn: () => unwrap(socialServices.friendship.requestsFrom(ids)),
    enabled: me !== null && ids.length > 0,
    placeholderData: keepPreviousData,
  });
}

export function useBlockedUsers() {
  const me = useMe();
  return usePaged({ queryKey: friendKeys.blocked(me ?? 'none'), load: (at) => socialServices.blocks.blockedPage(at), idOf: personId, enabled: me !== null });
}

/** Debounced search by username or display name. Terms under 2 characters send nothing. */
export function useUserSearch(rawTerm: string, delayMs = 350) {
  const me = useMe();
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const handle = setTimeout(() => setDebounced(rawTerm), delayMs);
    return () => clearTimeout(handle);
  }, [rawTerm, delayMs]);
  const term = cleanSearchTerm(debounced);
  const query = useQuery({
    queryKey: friendKeys.search(me ?? 'none', term ?? ''),
    queryFn: () => unwrap(socialServices.search.search(term ?? '')),
    enabled: me !== null && term !== null,
  });
  return { query, term, typing: cleanSearchTerm(rawTerm) !== term };
}

export function useRelationship(userId: string) {
  const me = useMe();
  return useQuery({
    queryKey: friendKeys.relationship(me ?? 'none', userId),
    queryFn: () => unwrap(socialServices.friendship.getRelationship(userId)),
    enabled: me !== null && userId.length > 0,
  });
}

export function useFriendCount(userId: string) {
  const me = useMe();
  return useQuery({
    queryKey: friendKeys.count(me ?? 'none', userId),
    queryFn: () => unwrap(socialServices.friendship.friendCount(userId)),
    enabled: me !== null && userId.length > 0,
  });
}

export function useFriendSuggestions() {
  const me = useMe();
  return useQuery({ queryKey: [...friendKeys.all, 'suggestions', me], queryFn: () => unwrap(socialServices.search.suggestions()), enabled: me !== null, retry: false });
}

export function useMutualFriends(userIds: string[]) {
  const me = useMe();
  return useQuery({ queryKey: [...friendKeys.all, 'mutual', me, userIds], queryFn: () => unwrap(socialServices.search.mutual(userIds)), enabled: me !== null && userIds.length > 0, retry: false });
}

function useInvalidateSocial() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: friendKeys.all });
    // most pages are for friends only: a new friend's opens, a former one's closes
    void queryClient.invalidateQueries({ queryKey: accountKeys.profileByUsername('').slice(0, 2) });
  };
}

export function useSendFriendRequest() {
  const invalidate = useInvalidateSocial();
  return useMutation<'pending' | 'accepted', Error, string>({ mutationFn: (id) => unwrap(socialServices.friendship.sendRequest(id)), onSettled: invalidate });
}

export function useRespondToRequest() {
  const invalidate = useInvalidateSocial();
  return useMutation<'accepted' | 'declined', Error, { requestId: string; accept: boolean }>({
    mutationFn: ({ requestId, accept }) => unwrap(socialServices.friendship.respond(requestId, accept)),
    onSettled: invalidate,
  });
}

export function useCancelRequest() {
  const invalidate = useInvalidateSocial();
  return useMutation<true, Error, string>({ mutationFn: (id) => unwrap(socialServices.friendship.cancel(id)), onSettled: invalidate });
}

export function useRemoveFriend() {
  const invalidate = useInvalidateSocial();
  return useMutation<true, Error, string>({ mutationFn: (id) => unwrap(socialServices.friendship.removeFriend(id)), onSettled: invalidate });
}

export function useBlockUser() {
  const invalidate = useInvalidateSocial();
  return useMutation<true, Error, string>({ mutationFn: (id) => unwrap(socialServices.blocks.block(id)), onSettled: invalidate });
}

export function useUnblockUser() {
  const invalidate = useInvalidateSocial();
  return useMutation<true, Error, string>({ mutationFn: (id) => unwrap(socialServices.blocks.unblock(id)), onSettled: invalidate });
}

/** Tells the server "I am active" now and then, only while the app is in the foreground. Failures are ignored on purpose. */
export function usePresenceHeartbeat(intervalMs = 60_000): void {
  const me = useMe();
  useEffect(() => {
    if (me === null) return undefined;
    let timer: ReturnType<typeof setInterval> | null = null;
    const touch = () => void socialServices.presence.touch();
    const start = () => {
      if (timer) return;
      touch();
      timer = setInterval(touch, intervalMs);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', (state) => (state === 'active' ? start() : stop()));
    return () => {
      sub.remove();
      stop();
    };
  }, [me, intervalMs]);
}

export function errorMessageOf(error: unknown, fallback = translate('common.shared.somethingWentWrongPleaseTry')): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
