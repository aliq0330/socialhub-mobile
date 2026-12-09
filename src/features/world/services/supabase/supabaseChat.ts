import type { SupabaseClient } from '@supabase/supabase-js';

import type { RoomResult } from '../../engine/ports.ts';
import type { RoomId } from '../../engine/types.ts';
import type { ChatMessage, ChatStatus, RoomChatService } from '../types.ts';

import { failure, success } from './errors.ts';
import { translate } from '../../../../core/i18n/translate.ts';

type ChatClient = Pick<SupabaseClient, 'rpc' | 'from' | 'channel' | 'removeChannel'>;

interface MessageRow {
  id: number | string;
  room_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

const toMessage = (r: MessageRow): ChatMessage => ({ id: String(r.id), roomId: r.room_id, userId: r.user_id, body: r.body, createdAt: r.created_at });

/** Maximum message length enforced by the database (500) - mirrored here so the UI can count down. */
export const MAX_MESSAGE_LENGTH = 500;

/**
 * In-room chat on the real backend. Sending goes through `post_message` (membership, mute and rate limits
 * are checked server-side). New messages arrive through Postgres Changes: low-frequency, RLS-filtered, so
 * blocked users' messages never reach you. Deletions are not delivered by Postgres Changes (the row stops
 * matching the select policy), so moderators also broadcast `message_removed` and clients re-sync history.
 */
export class SupabaseChatService implements RoomChatService {
  private readonly client: ChatClient;

  constructor(client: ChatClient) {
    this.client = client;
  }

  async history(roomId: RoomId, limit = 50): Promise<RoomResult<ChatMessage[]>> {
    try {
      const { data, error } = await this.client
        .from('room_messages')
        .select('id, room_id, user_id, body, created_at')
        .eq('room_id', roomId)
        .order('id', { ascending: false })
        .limit(Math.min(Math.max(limit, 1), 100));
      if (error) return failure(error);
      return success(((data ?? []) as MessageRow[]).map(toMessage).reverse());
    } catch (e) {
      return failure(e);
    }
  }

  async send(roomId: RoomId, body: string): Promise<RoomResult<ChatMessage>> {
    const text = body.trim();
    if (text.length === 0 || text.length > MAX_MESSAGE_LENGTH) return { ok: false, code: 'invalid_input', message: translate('multiplayer.supabaseChat.messagesMust1Characters', { MAX_MESSAGE_LENGTH }) };
    try {
      const { data, error } = await this.client.rpc('post_message', { rid: roomId, message: text });
      if (error) return failure(error);
      return success(toMessage(data as MessageRow));
    } catch (e) {
      return failure(e);
    }
  }

  async remove(messageId: string): Promise<RoomResult<true>> {
    try {
      const { error } = await this.client.rpc('delete_message', { message_id: Number(messageId) });
      return error ? failure(error) : success(true);
    } catch (e) {
      return failure(e);
    }
  }

  subscribe(roomId: RoomId, handlers: { onMessage(m: ChatMessage): void; onRemoved(id: string): void; onStatus?(s: ChatStatus): void }): () => void {
    const ch = this.client
      .channel(`chat:${roomId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_messages', filter: `room_id=eq.${roomId}` }, (p) => {
        handlers.onMessage(toMessage(p.new as MessageRow));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') handlers.onStatus?.('subscribed');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') handlers.onStatus?.('error');
        else if (status === 'CLOSED') handlers.onStatus?.('closed');
      });
    return () => void this.client.removeChannel(ch);
  }
}
