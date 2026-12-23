import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { create } from 'zustand';

import { readWorn, sameWorn, skinItemId, wornOf, type Worn } from '../engine/worn';
import { useEconomyUser, useEquip, useScopeItems, useUnequip } from './useEconomy';

/**
 * The skins I wear, ready before a game's picture is built: a copy of the server's answer kept on this phone for the signed-in person.
 * The server decides what is worn (only owned items); the copy only saves waiting. Without an account nothing is worn.
 */
const NOTHING: Worn = {};
const key = (user: string) => `economy.worn.${user}.v1`;

const useStore = create<{ user: string | null; worn: Readonly<Record<string, Worn>> }>(() => ({ user: null, worn: {} }));

function put(user: string, gameId: string, next: Worn): void {
  const s = useStore.getState();
  if (s.user !== user || sameWorn(s.worn[gameId] ?? NOTHING, next)) return;
  const worn = { ...s.worn, [gameId]: next };
  useStore.setState({ worn });
  void AsyncStorage.setItem(key(user), JSON.stringify(worn)).catch(() => {});
}

function useOwner(): string | null {
  const { user, live } = useEconomyUser();
  const who = live ? user : null;
  useEffect(() => {
    if (useStore.getState().user === who) return;
    useStore.setState({ user: who, worn: {} });
    if (!who) return;
    AsyncStorage.getItem(key(who))
      .then((text) => {
        const s = useStore.getState();
        // What the server said meanwhile wins over the file.
        if (text && s.user === who) useStore.setState({ worn: { ...readWorn(JSON.parse(text)), ...s.worn } });
      })
      .catch(() => {});
  }, [who]);
  return who;
}

/** Looks tried on in the store's fitting room: only what stands inside sees them; nothing is worn, sent or kept. */
const Trying = createContext<{ gameId: string; look: Worn; slot?: string } | null>(null);
export function TryOn({ gameId, look, slot, children }: { gameId: string; look: Worn; /** The counter one stands at. */ slot?: string; children: ReactNode }) {
  const value = useMemo(() => ({ gameId, look, slot }), [gameId, look, slot]);
  return createElement(Trying.Provider, { value }, children);
}

/** The counter whose goods are tried on now, for a game that shows some of them only at certain moments of a match; null outside the fitting room. */
export function useTryingSlot(gameId: string): string | null {
  const trying = useContext(Trying);
  return trying?.gameId === gameId ? trying.slot ?? null : null;
}

/** What I wear in this game: slot -> value of the game's `skins.ts`. Empty without an account. */
export function useWorn(gameId: string): Worn {
  useOwner();
  const mine = useStore((s) => s.worn[gameId]) ?? NOTHING;
  const trying = useContext(Trying);
  const over = trying?.gameId === gameId ? trying.look : NOTHING;
  return useMemo(() => (over === NOTHING ? mine : { ...mine, ...over }), [mine, over]);
}

/**
 * Reads my items of a game and keeps the copy in step. For pages BEFORE a match (store, game page, lobby, menus): during a match a changed
 * answer would build the 3D scene again.
 */
export function useSyncWorn(gameId: string): ReturnType<typeof useScopeItems> {
  const who = useOwner();
  const q = useScopeItems(gameId);
  const equipped = q.data?.equipped;
  useEffect(() => {
    if (who && equipped) put(who, gameId, wornOf(gameId, equipped));
  }, [who, gameId, equipped]);
  return q;
}

/** Puts a skin on or takes it off: at once on this phone, then on the server; a refusal puts the old one back. */
export function useWear(gameId: string): { wear(slot: string, value: string): Promise<boolean>; takeOff(slot: string): Promise<boolean>; busy: boolean } {
  const owner = useOwner();
  // In the fitting room the game's own settings must not wear anything.
  const who = useContext(Trying) ? null : owner;
  const equip = useEquip();
  const unequip = useUnequip();
  const { mutateAsync: on } = equip;
  const { mutateAsync: off } = unequip;
  const change = useCallback(
    async (next: (w: Worn) => Worn, tell: () => Promise<unknown>) => {
      if (!who) return false;
      const before = useStore.getState().worn[gameId] ?? NOTHING;
      put(who, gameId, next(before));
      try {
        await tell();
        return true;
      } catch {
        put(who, gameId, before);
        return false;
      }
    },
    [who, gameId],
  );
  const wear = useCallback((slot: string, value: string) => change((w) => ({ ...w, [slot]: value }), () => on({ itemId: skinItemId(gameId, slot, value), scope: gameId })), [change, on, gameId]);
  const takeOff = useCallback(
    (slot: string) => change((w) => Object.fromEntries(Object.entries(w).filter(([k]) => k !== slot)), () => off({ scope: gameId, slot })),
    [change, off, gameId],
  );
  return { wear, takeOff, busy: equip.isPending || unequip.isPending };
}
