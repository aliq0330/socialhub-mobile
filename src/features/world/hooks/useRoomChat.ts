import { useCallback, useEffect, useRef, useState } from 'react';

import type { RoomErrorCode } from '../engine/ports';
import type { ChatMessage } from '../services/types';

import { useWorldContext } from './useWorldContext';
import { translate } from '../../../core/i18n/translate.ts';

/** The last thing the server said about the place; `n` counts them. */
export interface PlaceNews {
  n: number;
  what: string;
  detail: Record<string, unknown>;
}
const NO_NEWS: PlaceNews = { n: 0, what: '', detail: {} };

/** History + live messages for one room. Hidden (removed) messages are dropped locally and re-checked on resync. */
export function useRoomChat(roomId: string | null, active: boolean) {
  const { services } = useWorldContext();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef(new Set<string>());
  /** Counts the server's hints that something of the place has changed (a table, the music, the ceremony). */
  const [placeNews, setPlaceNews] = useState<PlaceNews>(NO_NEWS);

  const reload = useCallback(async () => {
    if (!roomId) return;
    const r = await services.chat.history(roomId);
    if (r.ok) {
      seen.current = new Set(r.value.map((m) => m.id));
      setMessages(r.value);
    }
  }, [roomId, services]);

  useEffect(() => {
    if (!roomId || !active) return undefined;
    void reload();
    const off = services.chat.subscribe(roomId, {
      onMessage: (m) => {
        if (seen.current.has(m.id)) return;
        seen.current.add(m.id);
        setMessages((prev) => [...prev.slice(-199), m]);
      },
      onRemoved: (id) => setMessages((prev) => prev.filter((m) => m.id !== id)),
      onPlace: (p) => setPlaceNews((n) => ({ n: n.n + 1, what: String(p.what ?? ''), detail: p })),
      onStatus: (s) => {
        if (s === 'subscribed') void reload(); // catch up on anything missed while the channel was down
      },
    });
    // Deletions do not arrive through Postgres Changes, so re-sync history periodically.
    const poll = setInterval(() => void reload(), 45_000);
    return () => {
      off();
      clearInterval(poll);
    };
  }, [roomId, active, services, reload]);

  const send = useCallback(
    async (body: string): Promise<{ ok: true } | { ok: false; code: RoomErrorCode; message: string }> => {
      if (!roomId) return { ok: false, code: 'not_in_room', message: translate('multiplayer.useRoomChat.room') };
      const r = await services.chat.send(roomId, body);
      if (!r.ok) {
        setError(r.message);
        return r;
      }
      setError(null);
      if (!seen.current.has(r.value.id)) {
        seen.current.add(r.value.id);
        setMessages((prev) => [...prev.slice(-199), r.value]);
      }
      return { ok: true };
    },
    [roomId, services],
  );

  const remove = useCallback(
    async (id: string) => {
      const r = await services.chat.remove(id);
      if (r.ok) setMessages((prev) => prev.filter((m) => m.id !== id));
      return r;
    },
    [services],
  );

  return { messages, placeNews, error, send, remove, reload };
}
