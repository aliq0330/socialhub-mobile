import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useStore } from 'zustand';

import { ArenaWait } from './ArenaCards';
import type { PartyStore } from './partyStore';
import type { PartyHud } from './useParty';

/**
 * Parts of a game's view that follow only some fields of its summary. The view itself draws again when one of the quiet fields changes (`quiet` is the
 * game's `coarse` of `useParty`; give `hud.game` the type `Quiet`, and TypeScript finds everything that needs a part of its own). A clock, a bar or a
 * button that fills up stands in a `Live`, and only that is drawn again: on an old phone the whole view costs a picture (RULES.md J.14 c).
 */
export type Quiet<H, K extends readonly (keyof H)[]> = Pick<H, K[number]>;
export const quiet = <H,>(keys: readonly (keyof H)[]) => (h: H): unknown => keys.map((k) => h[k]);

const same = (a: unknown, b: unknown): boolean => Object.is(a, b) || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b));

/** These fields, as the same object until one of them changes. */
export function usePartyKeys<H, K extends keyof H>(store: PartyStore<H>, keys: readonly K[]): Pick<H, K> | null {
  const kept = useRef<Pick<H, K> | null>(null);
  /** The names of the fields: the list itself is a new one with every drawing. */
  const names = keys.join();
  const pick = useCallback(({ game }: { game: H | null }) => {
    const last = kept.current;
    if (!game) kept.current = null;
    else if (!last || keys.some((k) => !same(last[k], game[k]))) kept.current = game;
    return kept.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the names of the fields, not the list
  }, [names]);
  return useStore(store, pick);
}

/** `<Live store={store} keys={['left']}>{(g) => ...}</Live>`; nothing before the match is known. */
export function Live<H, K extends keyof H>({ store, keys, children }: { store: PartyStore<H>; keys: readonly K[]; children: (g: Pick<H, K>) => ReactNode }) {
  const g = usePartyKeys(store, keys);
  return g ? <>{children(g)}</> : null;
}

/** Calls `tell` whenever the number `of` gives changes to something above 0: the clock that is heard in the last seconds. */
export function Beat<H>({ store, of, tell }: { store: PartyStore<H>; of: (g: H) => number; tell: (n: number) => void }) {
  const n = useStore(store, ({ game }) => (game ? of(game) : 0));
  const now = useRef(tell);
  now.current = tell;
  useEffect(() => { if (n > 0) now.current(n); }, [n]);
  return null;
}

/** The line to the server and the count before the start (`ArenaWait`), where the count follows the match. */
export function PartyWait<H>({ store, hud, count, other, motion }: { store: PartyStore<H>; hud: Pick<PartyHud<H>, 'status' | 'error' | 'waitUntil' | 'tries'>; count: (g: H) => number; other: string; motion: boolean }) {
  const n = useStore(store, ({ game }) => (game ? count(game) : 0));
  return <ArenaWait hud={{ status: hud.status, count: n, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={other} motion={motion} />;
}

/** The game's hint under the display (`useCoach`), where its words follow the match. */
export function LiveHint<H>({ store, text, show, big }: { store: PartyStore<H>; text: (g: H) => string | null; show: (hint: string | null, big?: boolean) => ReactNode; big?: boolean }) {
  return <>{show(useStore(store, ({ game }) => (game ? text(game) : null)), big)}</>;
}
