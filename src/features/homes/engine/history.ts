/** Undo and redo: a list of documents. Steps of one gesture (a drag, a slider) belong together through their `tag`. */
export interface History<T> {
  past: readonly T[];
  now: T;
  future: readonly T[];
  tag: string | null;
}

const DEPTH = 120;
export const historyOf = <T>(now: T): History<T> => ({ past: [], now, future: [], tag: null });

export function commit<T>(h: History<T>, next: T, tag: string | null = null): History<T> {
  if (next === h.now) return h;
  if (tag !== null && tag === h.tag && h.past.length) return { ...h, now: next, future: [] };
  return { past: [...h.past, h.now].slice(-DEPTH), now: next, future: [], tag };
}

/** Ends a gesture: the next change is a step of its own. */
export const seal = <T>(h: History<T>): History<T> => (h.tag === null ? h : { ...h, tag: null });

export function undo<T>(h: History<T>): History<T> {
  const last = h.past[h.past.length - 1];
  return last === undefined ? h : { past: h.past.slice(0, -1), now: last, future: [h.now, ...h.future], tag: null };
}

export function redo<T>(h: History<T>): History<T> {
  const next = h.future[0];
  return next === undefined ? h : { past: [...h.past, h.now], now: next, future: h.future.slice(1), tag: null };
}
