import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import { chatServices } from '../services';
import type { ConversationFilter } from '../types';

export const chatKeys = {
  all: ['chat'] as const,
  conversations: (filter: ConversationFilter, archived = false) => [...chatKeys.all, 'conversations', filter, archived] as const,
  conversationsAll: () => [...chatKeys.all, 'conversations'] as const,
  detail: (id: string) => [...chatKeys.all, 'detail', id] as const,
  invites: (id: string) => [...chatKeys.all, 'invites', id] as const,
  notifications: () => [...chatKeys.all, 'notifications'] as const,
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

export function useNotifications() {
  return useQuery({ queryKey: chatKeys.notifications(), queryFn: async () => unwrap(await chatServices.chat.listNotifications()) });
}

/**
 * Keeps the conversation list and badges fresh: the database announces list changes on my private `inbox:<id>` topic.
 * Changes are coalesced so a burst of messages causes one refetch.
 */
export function useInboxSync(): void {
  const userId = useCurrentUserId();
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!userId || chatServices.realtime.source === 'mock') return undefined;
    const refresh = () => {
      if (timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversationsAll() });
      }, 300);
    };
    const stop = chatServices.realtime.subscribeInbox(userId, {
      onChange: refresh,
      // After a reconnect, anything missed while offline is picked up by a refetch.
      onStatus: (status) => {
        if (status === 'connected') refresh();
      },
    });
    return () => {
      stop();
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [userId, queryClient]);
}
