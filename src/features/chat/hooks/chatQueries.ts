import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import { NOTIFICATION_PAGE } from '../domain/inbox';
import { SHARED_PAGE } from '../domain/shared';
import { chatServices } from '../services';
import type { ConversationState } from '../services/chatService';
import type { ConversationDetail, ConversationFilter, SharedKind } from '../types';

export const chatKeys = {
  all: ['chat'] as const,
  conversations: (filter: ConversationFilter, archived = false) => [...chatKeys.all, 'conversations', filter, archived] as const,
  conversationsAll: () => [...chatKeys.all, 'conversations'] as const,
  detail: (id: string) => [...chatKeys.all, 'detail', id] as const,
  shared: (id: string, kind: SharedKind) => [...chatKeys.all, 'shared', id, kind] as const,
  overview: (id: string) => [...chatKeys.all, 'overview', id] as const,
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

/** What was shared in a chat, a page at a time. Read again whenever the page is opened. */
export function useShared(id: string, kind: SharedKind) {
  return useInfiniteQuery({
    queryKey: chatKeys.shared(id, kind),
    staleTime: 0,
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) => unwrap(await chatServices.chat.listShared(id, kind, pageParam)),
    getNextPageParam: (last) => (last.length >= SHARED_PAGE ? last[last.length - 1]!.seq : undefined),
  });
}

export function useOverview(id: string) {
  return useQuery({ queryKey: chatKeys.overview(id), staleTime: 0, queryFn: async () => unwrap(await chatServices.chat.overview(id)) });
}

/** Changes my own state of a chat (look, muted, pinned, archived): shown at once, taken back when the server refuses. */
function useDetailChange<T>(id: string, send: (value: T) => Promise<{ ok: true; value: unknown } | { ok: false; error: { message: string } }>, apply: (value: T, detail: ConversationDetail) => Partial<ConversationDetail>) {
  const client = useQueryClient();
  const key = chatKeys.detail(id);
  return useMutation<void, Error, T, { before: ConversationDetail | undefined }>({
    mutationFn: async (value) => void unwrap(await send(value)),
    onMutate: async (value) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<ConversationDetail>(key);
      if (before) client.setQueryData(key, { ...before, ...apply(value, before) });
      return { before };
    },
    onError: (_error, _value, context) => {
      if (context?.before) client.setQueryData(key, context.before);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: key });
      refreshInbox(client);
    },
  });
}

export function useSetConversationState(id: string) {
  return useDetailChange<ConversationState>(id, (state) => chatServices.chat.setState(id, state), (s, d) => ({ isMuted: s.muted ?? d.isMuted, isPinned: s.pinned ?? d.isPinned, isArchived: s.archived ?? d.isArchived }));
}

export function useSaveLook(id: string) {
  return useDetailChange<string | null>(id, (look) => chatServices.chat.setLook(id, look), (look) => ({ look }));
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
