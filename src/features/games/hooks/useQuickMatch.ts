import { useCallback, useEffect, useRef, useState } from 'react';

import type { QueueEntry } from '../engine/types';
import { gamesService } from '../services';

export type QuickMatchState =
  | { phase: 'joining' }
  | { phase: 'waiting'; entry: QueueEntry }
  | { phase: 'matched'; roomId: string }
  | { phase: 'expired' }
  | { phase: 'error'; message: string };

/**
 * Joins the quick-match queue for a game (at the chip table of `stake`; 0 = a friendly one; `choice`: the game's `quickBy` setting) and asks for the status every 2.5 s (each ask also retries matching on the server).
 * Leaving the screen before a match leaves the queue.
 */
export function useQuickMatch(gameId: string, stake = 0, choice?: string) {
  const [state, setState] = useState<QuickMatchState>({ phase: 'joining' });
  const matched = useRef(false);

  const apply = useCallback((entry: QueueEntry | null) => {
    if (!entry || entry.status === 'cancelled') return setState({ phase: 'expired' });
    if (entry.status === 'matched' && entry.roomId) {
      matched.current = true;
      return setState({ phase: 'matched', roomId: entry.roomId });
    }
    if (entry.status === 'expired') return setState({ phase: 'expired' });
    setState({ phase: 'waiting', entry });
  }, []);

  const join = useCallback(async () => {
    setState({ phase: 'joining' });
    const r = await gamesService.queueJoin(gameId, stake, choice);
    if (r.ok) apply(r.value);
    else setState({ phase: 'error', message: r.error.message });
  }, [gameId, stake, choice, apply]);

  useEffect(() => {
    matched.current = false;
    void join();
    return () => {
      if (!matched.current) void gamesService.queueLeave();
    };
  }, [join]);

  const waiting = state.phase === 'waiting';
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(async () => {
      const r = await gamesService.queueStatus();
      if (r.ok) apply(r.value);
    }, 2500);
    return () => clearInterval(id);
  }, [waiting, apply]);

  const cancel = useCallback(async () => {
    await gamesService.queueLeave();
    setState({ phase: 'expired' });
  }, []);

  return { state, retry: join, cancel };
}
