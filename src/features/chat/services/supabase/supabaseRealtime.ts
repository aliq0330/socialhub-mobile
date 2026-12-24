import { supabaseLive, type LiveClient, type OpenLive } from '../../../../core/relay/live.ts';
import { mapMessage } from '../../domain/mappers.ts';
import type { ConversationRealtimeHandlers, ConversationSubscription, InboxHandlers, RealtimeService } from '../chatService.ts';

export type RealtimeClient = LiveClient;

/**
 * `chat:<conversation id>` carries message/reaction/receipt/membership events written by database triggers plus typing events sent by
 * members; `inbox:<user id>` is written by the database only. They arrive through the relay on Cloudflare, or through private channels of
 * Supabase Realtime (`src/core/relay/live.ts`). Subscribing is not authorisation: both ask `can_use_chat_topic(topic)` in the database.
 * The caller catches up after (re)connecting with `list_messages(after_seq)`, because hints are not stored.
 */
export class SupabaseRealtimeService implements RealtimeService {
  readonly source = 'supabase' as const;
  private readonly open: OpenLive;

  constructor(client: LiveClient, open: OpenLive = supabaseLive(client)) {
    this.open = open;
  }

  subscribeConversation(conversationId: string, selfId: string, handlers: ConversationRealtimeHandlers): ConversationSubscription {
    handlers.onStatus('connecting');
    const channel = this.open(`chat:${conversationId}`, {
      events: ['message_created', 'message_updated', 'reaction', 'receipt', 'membership', 'typing'],
      onStatus: handlers.onStatus,
      onEvent: (event, p) => {
        switch (event) {
          case 'message_created':
            return handlers.onMessageCreated(mapMessage(p));
          case 'message_updated':
            return handlers.onMessageUpdated(mapMessage(p));
          case 'reaction':
            return handlers.onReaction({ messageId: String(p.message_id ?? ''), userId: String(p.user_id ?? ''), emoji: String(p.emoji ?? ''), added: p.added === true });
          case 'receipt':
            return handlers.onReceipt({ userId: String(p.user_id ?? '') });
          case 'membership':
            return handlers.onMembership();
          case 'typing': {
            const userId = String(p.user_id ?? '');
            // My own events do not come back, but never trust a payload to name someone else as me.
            if (userId && userId !== selfId) handlers.onTyping({ userId, typing: p.typing === true });
          }
        }
      },
    });
    let closed = false;
    return {
      sendTyping: (typing) => {
        if (!closed) channel.send('typing', { user_id: selfId, typing });
      },
      close: () => {
        closed = true;
        channel.close();
        handlers.onStatus('closed');
      },
    };
  }

  subscribeInbox(userId: string, handlers: InboxHandlers): () => void {
    const channel = this.open(`inbox:${userId}`, {
      events: ['conversation_updated', 'notification_created'],
      onStatus: (status) => handlers.onStatus?.(status),
      onEvent: (event, p) => {
        if (event === 'conversation_updated') handlers.onChange(typeof p.conversation_id === 'string' ? p.conversation_id : null, Number(p.seq) || 0);
        else if (typeof p.id === 'string') handlers.onNotification?.({ id: p.id, type: typeof p.type === 'string' ? p.type : '' });
      },
    });
    return () => channel.close();
  }
}
