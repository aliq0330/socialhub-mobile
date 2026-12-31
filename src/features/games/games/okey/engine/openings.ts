import type { PublicEvent } from './types.ts';

/** What a seat opened with in this hand (101): the worth of its groups, or how many pairs. null = not opened. */
export type Opening = { total: number; pairs: boolean } | null;

/** The openings after some events: the first one of a hand counts, laying more groups later changes nothing, and who took everything back has none. */
export function openingsAfter(was: readonly Opening[] | undefined, events: readonly PublicEvent[], opened: readonly boolean[]): Opening[] {
  const by: Opening[] = [0, 1, 2, 3].map((i) => was?.[i] ?? null);
  for (const e of events) {
    if (e.e === 'open' && !by[e.seat]) by[e.seat] = { total: e.total, pairs: e.pairs };
  }
  return by.map((x, i) => (opened[i] ? x : null));
}
