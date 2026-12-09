import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

import type { ControlEvent, PresenceMember, TransportHandlers, WorldTransport } from '../../engine/ports.ts';
import type { EmotePacket, MovePacket } from '../../engine/protocol.ts';
import type { RoomId } from '../../engine/types.ts';

export type RealtimeClient = Pick<SupabaseClient, 'channel' | 'removeChannel' | 'realtime'>;

export interface SupabaseTransportOptions {
  /** Supplies the user's JWT for private channels. Defaults to whatever the client already holds. */
  getAccessToken?: () => Promise<string | null>;
}

interface PresenceMeta {
  e?: number;
  t?: number;
}

/**
 * Realtime transport on a PRIVATE Supabase channel `room:<id>`:
 *   - Broadcast `move` / `emote` / `ctl` for high-frequency data (never Postgres Changes),
 *   - Presence for "who is here" (key = user id, meta = join epoch).
 * Channel access is decided by the `realtime.messages` RLS policies (members only). On any error the channel
 * is removed instead of left to library auto-rejoin, so the engine's own backoff stays in control.
 */
export class SupabaseRealtimeTransport implements WorldTransport {
  private channel: RealtimeChannel | null = null;
  private closing = false;
  private readonly client: RealtimeClient;
  private readonly options: SupabaseTransportOptions;

  constructor(client: RealtimeClient, options: SupabaseTransportOptions = {}) {
    this.client = client;
    this.options = options;
  }

  async open(roomId: RoomId, self: { userId: string; epoch: number }, handlers: TransportHandlers): Promise<void> {
    await this.close();
    this.closing = false;
    if (this.options.getAccessToken) {
      const token = await this.options.getAccessToken();
      if (token) await this.client.realtime.setAuth(token);
    }
    const ch = this.client.channel(`room:${roomId}`, {
      config: { private: true, broadcast: { self: false, ack: false }, presence: { key: self.userId } },
    });
    this.channel = ch;

    ch.on('broadcast', { event: 'move' }, (m) => handlers.onMove(m.payload));
    ch.on('broadcast', { event: 'emote' }, (m) => handlers.onEmote(m.payload));
    ch.on('broadcast', { event: 'ctl' }, (m) => handlers.onControl(m.payload as ControlEvent));
    ch.on('presence', { event: 'sync' }, () => handlers.onPresence(readPresence(ch)));

    ch.subscribe((status) => {
      if (this.channel !== ch) return; // a newer open() replaced this channel
      if (status === 'SUBSCRIBED') {
        ch.track({ e: self.epoch, t: Date.now() })
          .then(() => handlers.onStatus('subscribed'))
          .catch(() => this.fail(ch, handlers, 'error'));
      } else if (status === 'CHANNEL_ERROR') this.fail(ch, handlers, 'error');
      else if (status === 'TIMED_OUT') this.fail(ch, handlers, 'timed_out');
      else if (status === 'CLOSED' && !this.closing) this.fail(ch, handlers, 'closed');
    });
  }

  private fail(ch: RealtimeChannel, handlers: TransportHandlers, status: 'error' | 'timed_out' | 'closed'): void {
    if (this.channel === ch) this.channel = null;
    void this.client.removeChannel(ch);
    handlers.onStatus(status);
  }

  async close(): Promise<void> {
    const ch = this.channel;
    this.channel = null;
    this.closing = true;
    if (ch) await this.client.removeChannel(ch);
  }

  /** Only a joined channel sends: otherwise the library would fall back to the HTTP broadcast endpoint. */
  private send(event: string, payload: unknown): void {
    const ch = this.channel;
    if (!ch || ch.state !== 'joined') return;
    void ch.send({ type: 'broadcast', event, payload }).catch(() => undefined);
  }

  sendMove(packet: MovePacket): void {
    this.send('move', packet);
  }
  sendEmote(packet: EmotePacket): void {
    this.send('emote', packet);
  }
  sendControl(event: ControlEvent): void {
    this.send('ctl', event);
  }
}

function readPresence(ch: RealtimeChannel): PresenceMember[] {
  const out: PresenceMember[] = [];
  const state = ch.presenceState() as Record<string, PresenceMeta[]>;
  for (const [userId, metas] of Object.entries(state)) {
    let epoch = 0;
    let joinedAt = 0;
    for (const m of metas) {
      if (typeof m.e === 'number' && m.e >= epoch) {
        epoch = m.e;
        joinedAt = typeof m.t === 'number' ? m.t : 0;
      }
    }
    out.push({ userId, epoch, joinedAt });
  }
  return out;
}
