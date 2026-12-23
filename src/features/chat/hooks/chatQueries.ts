import { useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import { NOTIFICATION_PAGE } from '../domain/inbox';
import { chatServices } from '../services';
import type { ConversationFilter } from '../types';

export const chatKeys = {
  all: ['chat'] as const,
  conversations: (filter: ConversationFilter, archived = false) => [...chatKeys.all, 'conversations', filter, archived] as const,
  conversationsAll: () => [...chatKeys.all, 'conversations'] as const,
  detail: (id: string) => [...chatKeys.all, 'detail', id] as const,
  invites: (id: string) => [...chatKeys.all, 'invites', id] as const,
  notifications: () => [...chatKeys.all, 'notifications'] as const,
  counts: () => [...chatKeys.all, 'counts'] as const,
};

export function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

export function useConversations(filter: ConversationFilter = 'all', includeArchived = false) {
  return useQuery({ queryKey: chatKeys.conversations(filter, includeArchived), queryFn: async () => unwrap(await chatServices.chat.listConversations(filter, includeArchived)) });
}

export function useConversationDetail(id: string) {
  return useQuery({ queryKey: chatKeys.detail(id), queryFn: async () => unwrap(await chatServices.chat.getConversation(id)) });
}

/** The bell list in pages, newest first. */
export function useNotifications() {
  const me = useCurrentUserId();
  return useInfiniteQuery({
    queryKey: chatKeys.notifications(),
    enabled: me !== null,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => unwrap(await chatServices.chat.listNotifications(pageParam)),
    getNextPageParam: (last) => (last.length >= NOTIFICATION_PAGE ? last[last.length - 1]!.createdAt : undefined),
  });
}

/** What waits for me, for the tab bar and the bell. */
export function useInboxCounts() {
  const me = useCurrentUserId();
  return useQuery({ queryKey: chatKeys.counts(), enabled: me !== null, queryFn: async () => unwrap(await chatServices.chat.inboxCounts()) });
}

/** After anything that changes what waits for me: the conversation list, the bell list and the numbers. */
export function refreshInbox(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: chatKeys.conversationsAll() });
  void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
  void queryClient.invalidateQueries({ queryKey: chatKeys.counts() });
}
