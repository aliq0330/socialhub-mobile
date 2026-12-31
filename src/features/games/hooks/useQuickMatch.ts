import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { QueueEntry } from '../engine/types';
import { gamesService } from '../services';

export type QuickMatchState =
  | { phase: 'joining' }
  | { phase: 'waiting'; entry: QueueEntry }
  | { phase: 'matched'; roomId: string }
  | { phase: 'stopped' }
  | { phase: 'error'; message: string };

/**
 * Joins the quick-match queue for a game (at the chip table of `stake`; 0 = a friendly one; `choice`: the game's `quickBy` setting) and asks for the status every 2.5 s (each ask also retries matching on the server).
 * The search goes on as long as this screen asks; the server forgets a phone that has not asked for twenty seconds, and when it comes back the search
 * begins again by itself. Leaving the screen before a match leaves the queue.
 */
export function useQuickMatch(gameId: string, stake = 0, choice?: string) {
  const [state, setState] = useState<QuickMatchState>({ phase: 'joining' });
  const matched = useRef(false);
  const again = useRef(() => {});

  const apply = useCallback((entry: QueueEntry | null) => {
    if (!entry || entry.status === 'cancelled') return setState({ phase: 'stopped' });
    if (entry.status === 'matched' && entry.roomId) {
      matched.current = true;
      return setState({ phase: 'matched', roomId: entry.roomId });
    }
    if (entry.status === 'expired') return again.current();
    setState({ phase: 'waiting', entry });
  }, []);

  const join = useCallback(async () => {
    setState({ phase: 'joining' });
    const r = await gamesService.queueJoin(gameId, stake, choice);
    if (r.ok) apply(r.value);
    else setState({ phase: 'error', message: r.error.message });
  }, [gameId, stake, choice, apply]);

  useEffect(() => { again.current = () => void join(); }, [join]);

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
    let here = true;
    const ask = async () => {
      const r = await gamesService.queueStatus();
      if (r.ok && here) apply(r.value);
    };
    const id = setInterval(() => void ask(), 2500);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void ask(); });
    return () => {
      here = false;
      clearInterval(id);
      sub.remove();
    };
  }, [waiting, apply]);

  const cancel = useCallback(async () => {
    setState({ phase: 'stopped' });
    await gamesService.queueLeave();
  }, []);

  return { state, retry: join, cancel };
}
