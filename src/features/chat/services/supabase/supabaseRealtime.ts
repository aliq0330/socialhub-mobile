import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

import { mapMessage } from '../../domain/mappers.ts';
import type { ConversationRealtimeHandlers, ConversationSubscription, RealtimeService, RealtimeStatus } from '../chatService.ts';

export type RealtimeClient = Pick<SupabaseClient, 'channel' | 'removeChannel' | 'realtime' | 'auth'>;

type Json = Record<string, unknown>;
const unwrap = (message: unknown): Json => {
  const m = (message && typeof message === 'object' ? message : {}) as Json;
  const payload = m.payload;
  return payload && typeof payload === 'object' ? (payload as Json) : {};
};

function toStatus(status: string): RealtimeStatus {
  if (status === 'SUBSCRIBED') return 'connected';
  if (status === 'CLOSED') return 'closed';
  return 'reconnecting'; // CHANNEL_ERROR, TIMED_OUT
}

/**
 * Private Broadcast topics. `chat:<conversation id>` carries message/reaction/receipt/membership events written by
 * database triggers plus typing events sent by members; `inbox:<user id>` is written by the database only.
 * Subscribing is not authorisation: `realtime.messages` policies call `can_use_chat_topic(topic)` on the server.
 * The caller catches up after (re)connecting with `list_messages(after_seq)`, because Broadcast is not stored.
 */
export class SupabaseRealtimeService implements RealtimeService {
  readonly source = 'supabase' as const;
  private readonly client: RealtimeClient;

  constructor(client: RealtimeClient) {
    this.client = client;
  }

  private async authorize(): Promise<void> {
    const token = (await this.client.auth.getSession()).data.session?.access_token;
    if (token) await this.client.realtime.setAuth(token);
  }

  subscribeConversation(conversationId: string, selfId: string, handlers: ConversationRealtimeHandlers): ConversationSubscription {
    let channel: RealtimeChannel | null = null;
    let closed = false;
    handlers.onStatus('connecting');

    void this.authorize().then(() => {
      if (closed) return;
      const ch = this.client.channel(`chat:${conversationId}`, { config: { private: true, broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'message_created' }, (m) => handlers.onMessageCreated(mapMessage(unwrap(m))))
        .on('broadcast', { event: 'message_updated' }, (m) => handlers.onMessageUpdated(mapMessage(unwrap(m))))
        .on('broadcast', { event: 'reaction' }, (m) => {
          const p = unwrap(m);
          handlers.onReaction({ messageId: String(p.message_id ?? ''), userId: String(p.user_id ?? ''), emoji: String(p.emoji ?? ''), added: p.added === true });
        })
        .on('broadcast', { event: 'receipt' }, (m) => handlers.onReceipt({ userId: String(unwrap(m).user_id ?? '') }))
        .on('broadcast', { event: 'membership' }, () => handlers.onMembership())
        .on('broadcast', { event: 'typing' }, (m) => {
          const p = unwrap(m);
          const userId = String(p.user_id ?? '');
          // The sender's own events are ignored (self:false), but never trust a payload to name someone else as me.
          if (userId && userId !== selfId) handlers.onTyping({ userId, typing: p.typing === true });
        })
        .subscribe((status) => {
          if (!closed) handlers.onStatus(toStatus(status));
        });
      channel = ch;
    });

    return {
      sendTyping: (typing) => {
        if (!channel || closed) return;
        void channel.send({ type: 'broadcast', event: 'typing', payload: { user_id: selfId, typing } });
      },
      close: () => {
        closed = true;
        if (channel) void this.client.removeChannel(channel);
        channel = null;
        handlers.onStatus('closed');
      },
    };
  }

  subscribeInbox(userId: string, handlers: { onChange(conversationId: string | null): void; onStatus?(status: RealtimeStatus): void }): () => void {
    let channel: RealtimeChannel | null = null;
    let closed = false;
    void this.authorize().then(() => {
      if (closed) return;
      const ch = this.client.channel(`inbox:${userId}`, { config: { private: true, broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'conversation_updated' }, (m) => {
        const p = unwrap(m);
        handlers.onChange(typeof p.conversation_id === 'string' ? p.conversation_id : null);
      })
        // Something new in the bell that is not a new message of a chat (those already announce the conversation).
        .on('broadcast', { event: 'notification_created' }, () => handlers.onChange(null))
        .subscribe((status) => {
        if (!closed) handlers.onStatus?.(toStatus(status));
      });
      channel = ch;
    });
    return () => {
      closed = true;
      if (channel) void this.client.removeChannel(channel);
      channel = null;
    };
  }
}
