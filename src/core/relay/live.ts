import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

import { readHint } from './hints.ts';
import { TopicLine, type TopicLineOptions } from './topicLine.ts';

export type LiveStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface LiveHandlers {
  /** Events this topic carries; others are not delivered. */
  events: readonly string[];
  onEvent(event: string, payload: Record<string, unknown>): void;
  /** `connected` is said again after every interruption: whoever listens then loads what they missed (hints are not stored anywhere). */
  onStatus(status: LiveStatus): void;
}

export interface LiveChannel {
  send(event: string, payload: Record<string, unknown>): void;
  close(): void;
}

/** Opens one topic of hints (`topics.ts`). Opening is not permission: the server asks the database who may listen. */
export type OpenLive = (topic: string, handlers: LiveHandlers) => LiveChannel;

export type LiveClient = Pick<SupabaseClient, 'channel' | 'removeChannel' | 'realtime' | 'auth'>;

const payloadOf = (message: unknown): Record<string, unknown> => {
  const p = message && typeof message === 'object' ? (message as { payload?: unknown }).payload : null;
  return p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
};

/** The topic as a private Broadcast channel of Supabase Realtime. `realtime.messages` policies decide who may listen. */
export function supabaseLive(client: LiveClient): OpenLive {
  return (topic, handlers) => {
    let channel: RealtimeChannel | null = null;
    let closed = false;
    void (async () => {
      try {
        const token = (await client.auth.getSession()).data.session?.access_token;
        if (token) await client.realtime.setAuth(token);
      } catch {
        // without a fresh token the channel reports an error
      }
      if (closed) return;
      let ch = client.channel(topic, { config: { private: true, broadcast: { self: false, ack: false } } });
      for (const event of handlers.events) ch = ch.on('broadcast', { event }, (m) => { if (!closed) handlers.onEvent(event, payloadOf(m)); });
      ch.subscribe((status) => {
        if (!closed) handlers.onStatus(status === 'SUBSCRIBED' ? 'connected' : status === 'CLOSED' ? 'closed' : 'reconnecting');
      });
      channel = ch;
    })();
    return {
      send: (event, payload) => {
        if (channel && !closed) void channel.send({ type: 'broadcast', event, payload });
      },
      close: () => {
        closed = true;
        if (channel) void client.removeChannel(channel);
        channel = null;
      },
    };
  };
}

export interface RelayLiveOptions extends Pick<TopicLineOptions, 'url' | 'getAccessToken' | 'createSocket' | 'now' | 'random'> {
  /** Listens while the relay cannot be reached: the database tells both. */
  standIn: OpenLive;
}

/** The relay gets this long (first time, and after a loss) before the stand-in is opened as well. */
export const STAND_IN_AFTER_MS = 4000;

/**
 * The topic through the relay on Cloudflare. While the relay is away (server restarting, daily allowance used up, not connected to the
 * database yet) the stand-in takes over, and it is closed as soon as the relay is back. Only one of them is listened to at a time.
 */
export function relayLive(options: RelayLiveOptions): OpenLive {
  return (topic, handlers) => {
    let open = false;
    let closed = false;
    let standIn: LiveChannel | null = null;
    let standInUp = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const wait = () => {
      if (closed || timer || standIn) return;
      timer = setTimeout(() => {
        timer = null;
        if (closed || open) return;
        standIn = options.standIn(topic, {
          events: handlers.events,
          onEvent: (event, payload) => { if (!closed && !open) handlers.onEvent(event, payload); },
          onStatus: (status) => {
            standInUp = status === 'connected';
            if (!closed && !open) handlers.onStatus(standInUp ? 'connected' : 'reconnecting');
          },
        });
      }, STAND_IN_AFTER_MS);
    };
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      standIn?.close();
      standIn = null;
      standInUp = false;
    };

    const line = new TopicLine<{ e: string; p: Record<string, unknown> }>({
      url: options.url,
      topic,
      getAccessToken: options.getAccessToken,
      createSocket: options.createSocket,
      now: options.now,
      random: options.random,
      onOpen: () => {
        open = true;
        stop();
        handlers.onStatus('connected');
      },
      onLost: () => {
        if (open) handlers.onStatus('reconnecting');
        open = false;
        wait();
      },
      onPacket: (raw) => {
        const hint = readHint(raw);
        if (hint && handlers.events.includes(hint.event)) handlers.onEvent(hint.event, hint.payload);
      },
    });
    wait();

    return {
      send: (event, payload) => {
        if (open) line.send({ e: event, p: payload });
        else if (standInUp) standIn?.send(event, payload);
      },
      close: () => {
        closed = true;
        stop();
        line.close();
      },
    };
  };
}
