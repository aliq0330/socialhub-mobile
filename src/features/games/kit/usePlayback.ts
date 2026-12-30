import { useEffect, useRef, useState } from 'react';

import { useScoreHold } from './talk/desk';

/** Anything a referee game writes into its log. */
export interface Numbered {
  seq: number;
}

/**
 * Moves arrive as facts; the screen plays them one after another. While an event is still on its way its result is not shown yet. Someone who
 * opens a running match sees the board as it is, without a replay.
 */
export function usePlayback<E extends Numbered>(log: readonly E[], length: (e: E) => number, onStart: (e: E) => void, onEnd: (e: E) => void): { now: E | null; pending: readonly E[] } {
  const seen = useRef(log.at(-1)?.seq ?? 0);
  const queue = useRef<E[]>([]);
  const [now, setNow] = useState<E | null>(null);
  const [, bump] = useState(0);
  const calls = useRef({ length, onStart, onEnd });
  calls.current = { length, onStart, onEnd };

  useEffect(() => {
    const fresh = log.filter((e) => e.seq > seen.current);
    if (fresh.length === 0) return;
    seen.current = fresh.at(-1)!.seq;
    queue.current.push(...fresh);
    bump((n) => n + 1);
    setNow((n) => n ?? queue.current.shift() ?? null);
  }, [log]);

  useEffect(() => {
    if (!now) return;
    calls.current.onStart(now);
    const id = setTimeout(() => {
      calls.current.onEnd(now);
      setNow(queue.current.shift() ?? null);
    }, calls.current.length(now));
    return () => clearTimeout(id);
  }, [now]);

  // Events of this render that the effect above has not taken in yet count as pending too, so a result never flashes up before its shell.
  const ahead = log.filter((e) => e.seq > seen.current && !queue.current.includes(e));
  useScoreHold(now !== null || ahead.length > 0);
  return { now, pending: [...(now ? [now] : []), ...queue.current, ...ahead] };
}
