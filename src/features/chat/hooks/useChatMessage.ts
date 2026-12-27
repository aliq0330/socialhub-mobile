import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { toggleMine } from '../domain/reactions';
import { roomLink } from '../domain/roomLink';
import { chatError } from '../errors';
import { chatServices } from '../services';
import type { ChatMessage } from '../types';
import { chatKeys, unwrap } from './chatQueries';

/** What the caller already knows of a message is shown at once, before the server is asked. */
export function keepMessage(client: QueryClient, message: ChatMessage): void {
  if (message.seq !== null) client.setQueryData(chatKeys.message(message.conversationId, message.seq), message);
}

/** The room heard something new about a message: the file screen shows it too, when it has that message open. */
export function mirrorMessage(client: QueryClient, message: ChatMessage | undefined): void {
  if (message && message.seq !== null && client.getQueryData(chatKeys.message(message.conversationId, message.seq))) keepMessage(client, message);
}

/** One message by its place in the chat, with what can be done to it. */
export function useChatMessage(conversationId: string, seq: number) {
  const client = useQueryClient();
  const key = chatKeys.message(conversationId, seq);
  const query = useQuery({
    queryKey: key,
    staleTime: 0,
    queryFn: async () => {
      const page = unwrap(await chatServices.chat.listMessages(conversationId, { beforeSeq: seq + 1, limit: 1 }));
      const message = page.items.find((m) => m.seq === seq);
      if (!message) throw new Error(chatError('not_found').message);
      return message;
    },
  });
  const change = (messageId: string, update: (m: ChatMessage) => ChatMessage) => {
    client.setQueryData<ChatMessage>(key, (m) => (m ? update(m) : m));
    roomLink.change(conversationId, messageId, update);
  };
  const react = useMutation<void, Error, { message: ChatMessage; emoji: string }>({
    mutationFn: async ({ message, emoji }) => void unwrap(await chatServices.chat.toggleReaction(message.id, emoji)),
    onMutate: async ({ message, emoji }) => {
      await client.cancelQueries({ queryKey: key });
      change(message.id, (m) => ({ ...m, reactions: toggleMine(m.reactions, emoji) }));
    },
    onError: (_error, { message, emoji }) => change(message.id, (m) => ({ ...m, reactions: toggleMine(m.reactions, emoji) })),
  });
  const remove = useMutation<void, Error, ChatMessage>({
    mutationFn: async (message) => void unwrap(await chatServices.chat.remove(message.id)),
    onSuccess: (_done, message) => {
      change(message.id, (m) => ({ ...m, deletedAt: new Date().toISOString(), content: null, attachments: [] }));
      void client.invalidateQueries({ queryKey: chatKeys.sharedAll(conversationId) });
      void client.invalidateQueries({ queryKey: chatKeys.overview(conversationId) });
    },
  });
  return { query, react, remove };
}
