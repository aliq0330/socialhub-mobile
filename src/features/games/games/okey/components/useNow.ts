import { useEffect, useState } from 'react';

import { TURN_MS } from '../engine/types.ts';

/** The device clock in ms, re-read every `every` ms while `active` (the turn clock only ticks while a clock is running). */
export function useNow(active: boolean, every = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const h = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(h);
  }, [active, every]);
  return now;
}

/** 0..1 of the turn that ends then. Only for the small part that shows it: it is drawn again four times a second. */
export function useTurnLeft(endsAt: number): number {
  return Math.max(0, Math.min(1, (endsAt - useNow(true)) / TURN_MS));
}

/** Draws the view again at the moment when the next of these things is older than `ms`, and not before. */
export function useWhile(things: readonly { at: number }[], ms: number): void {
  const [, again] = useState(0);
  const now = Date.now();
  const next = things.reduce((first, x) => (x.at + ms > now ? Math.min(first, x.at + ms) : first), Infinity);
  useEffect(() => {
    if (next === Infinity) return undefined;
    const h = setTimeout(() => again((n) => n + 1), Math.max(0, next - Date.now()) + 20);
    return () => clearTimeout(h);
  }, [next]);
}
