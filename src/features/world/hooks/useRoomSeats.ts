import { useCallback, useEffect, useRef, useState } from 'react';

import type { RoomResult } from '../engine/ports';
import { newerSeats, readSeats, type RoomSeats, type SeatAct } from '../engine/seats';
import type { RoomRules } from '../services/types';

import type { PlaceNews } from './useRoomChat';
import { useWorldContext } from './useWorldContext';

/**
 * The talking seats of the room I am in: read once, then kept by the hints of the database (each carries the whole row); the heartbeat says when one was
 * missed (`rev`). Null in the demo and until they are known.
 */
export function useRoomSeats(roomId: string | null, news: PlaceNews, rev: number | null) {
  const { services } = useWorldContext();
  const service = services.seats;
  const [held, setHeld] = useState<{ room: string; seats: RoomSeats } | null>(null);
  const put = useCallback((room: string, next: RoomSeats) => setHeld((h) => ({ room, seats: newerSeats(h?.room === room ? h.seats : null, next)! })), []);
  const seats = held && held.room === roomId ? held.seats : null;
  const have = useRef<number | null>(null);
  have.current = seats?.rev ?? null;

  const load = useCallback(async () => {
    if (!roomId || !service) return;
    const r = await service.seats(roomId);
    if (r.ok) put(roomId, r.value);
  }, [roomId, service, put]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (rev !== null && have.current !== null && rev > have.current) void load();
  }, [rev, load]);
  const { n, what, detail } = news;
  useEffect(() => {
    const now = what === 'seats' ? readSeats(detail.now) : null;
    if (now && roomId) put(roomId, now);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per hint
  }, [n]);

  /** The answer is the whole row; what went wrong comes back as a sentence. */
  const take = async (r: Promise<RoomResult<RoomSeats>>): Promise<string | null> => {
    const room = roomId;
    const answer = await r;
    if (!answer.ok) return answer.message;
    if (room) put(room, answer.value);
    return null;
  };
  return {
    seats,
    act: async (what2: SeatAct, target?: string, seat?: number) => (service && roomId ? take(service.seat(roomId, what2, target, seat)) : null),
    rules: async (rules: RoomRules) => (service && roomId ? take(service.setRules(roomId, rules)) : null),
  };
}
