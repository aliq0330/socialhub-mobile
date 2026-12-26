import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { createStore, type StoreApi } from 'zustand/vanilla';

/**
 * The summary of a match for the display, twelve times a second. A part that shows a number which changes all the time (a clock, a bar, a button that
 * fills up) follows only that number with `usePartyPart`; the view around it is not drawn again (RULES.md J.14 c).
 */
export type PartyStore<H> = StoreApi<{ game: H | null }>;
export const createPartyStore = <H,>(): PartyStore<H> => createStore<{ game: H | null }>(() => ({ game: null }));

/** Only a change in what `pick` returns (compared field by field) draws the caller again. */
export function usePartyPart<H, T>(store: PartyStore<H>, pick: (game: H | null) => T): T {
  return useStore(store, useShallow((s) => pick(s.game)));
}
