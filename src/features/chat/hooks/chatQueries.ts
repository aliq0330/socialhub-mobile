import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import { usePaged } from '@/shared/paging';

import { NOTIFICATION_PAGE } from '../domain/inbox';
import { SHARED_PAGE } from '../domain/shared';
import { chatServices } from '../services';
import type { ConversationState } from '../services/chatService';
import type { Conversation, ConversationCursor, ConversationDetail, ConversationView, SharedKind } from '../types';
import { CONVERSATIONS_KEY, dropConversation, patchConversation, syncConversations } from './conversationSync';

export const chatKeys = {
  all: ['chat'] as const,
  conversations: (view: ConversationView, search = '') => [...CONVERSATIONS_KEY, view, search] as const,
  conversationsAll: () => CONVERSATIONS_KEY,
  detail: (id: string) => [...chatKeys.all, 'detail', id] as const,
  message: (id: string, seq: number) => [...chatKeys.all, 'message', id, seq] as const,
  sharedAll: (id: string) => [...chatKeys.all, 'shared', id] as const,
  shared: (id: string, kind: SharedKind) => [...chatKeys.all, 'shared', id, kind] as const,
  overview: (id: string) => [...chatKeys.all, 'overview', id] as const,
  invites: (id: string) => [...chatKeys.all, 'invites', id] as const,
  poll: (messageId: string) => [...chatKeys.all, 'poll', messageId] as const,
  notifications: () => [...chatKeys.all, 'notifications'] as const,
  counts: () => [...chatKeys.all, 'counts'] as const,
};

export function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

/**
 * My chats, a page at a time. What changes afterwards is put into the loaded pages by `conversationSync.ts`, so the list is read again only
 * after some minutes.
 */
export function useConversations(view: ConversationView = 'all', search = '') {
  const term = search.trim();
  return usePaged<Conversation, ConversationCursor>({
    queryKey: chatKeys.conversations(view, term),
    staleTime: 3 * 60_000,
    load: (cursor) => chatServices.chat.conversationPage(view, term, cursor),
    idOf: (c) => c.id,
  });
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
      void syncConversations(client, [id]);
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

/** I changed something in one chat (read, muted, pinned, archived): shown in the lists at once, then as the server has it. */
export function chatChanged(queryClient: QueryClient, id: string, change: Partial<Conversation>): void {
  patchConversation(queryClient, id, change);
  void syncConversations(queryClient, [id]);
  refreshInbox(queryClient);
}

/** What a chat I just emptied looks like in the list; it keeps its place. */
export const emptied = (c: Conversation): Partial<Conversation> => ({ unreadCount: 0, markedUnread: false, sortAt: c.sortAt ?? c.lastMessageAt, lastMessageAt: null, lastMessageType: null, lastMessagePreview: null, lastMessageSenderId: null, lastMessageSenderName: null });

/** I deleted a chat: gone from the lists, then as the server has it (somebody may have written in the same moment). */
export function chatDeleted(queryClient: QueryClient, id: string): void {
  dropConversation(queryClient, id);
  void syncConversations(queryClient, [id]);
  refreshInbox(queryClient);
}

export const stateChange = (state: ConversationState): Partial<Conversation> => ({
  ...(state.muted === undefined ? {} : { isMuted: state.muted }),
  ...(state.pinned === undefined ? {} : { isPinned: state.pinned }),
  ...(state.archived === undefined ? {} : { archivedAt: state.archived ? new Date().toISOString() : null }),
});

/** After anything that changes what waits for me: the bell list and the numbers. The chat list has its own way (`conversationSync.ts`). */
export function refreshInbox(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
  void queryClient.invalidateQueries({ queryKey: chatKeys.counts() });
}
