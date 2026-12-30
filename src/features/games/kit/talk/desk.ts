import { createContext, useCallback, useContext, useEffect } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { Person } from '../../engine/types';

/** What lies over a match, a lobby or the results: the scoreboard, the chat, a person's card (docs/MATCH-TALK.md). */
export interface DeskState {
  score: boolean;
  chat: boolean;
  person: Person | null;
  /** Something was written that I have not opened yet. */
  unread: boolean;
  /** Upper left corner of the free picture, told by the frames of the kit (`usePicture`); null = the game's own place. */
  corner: { left: number; top: number } | null;
}

export interface Desk {
  store: StoreApi<DeskState>;
  /** The match has a scoreboard; it has a written chat of the desk. */
  scores: boolean;
  chat: boolean;
  /** Opens somebody's card; nothing happens for the computer. */
  person(who: Person | string | null | undefined): void;
  /** While something is still flying or being played the board waits with the new numbers. */
  hold(key: object, on: boolean): void;
  /** Games in real time: where the newest picture of the server is read. */
  live: { read: (() => unknown) | null };
}

export const createDeskStore = (): StoreApi<DeskState> => createStore<DeskState>(() => ({ score: false, chat: false, person: null, unread: false, corner: null }));
export const DeskContext = createContext<Desk | null>(null);
/** Null where there is no desk: a replay, the store's fitting room. */
export const useDesk = (): Desk | null => useContext(DeskContext);

/** A view that plays moves one after another tells the scoreboard to wait until they have been seen. */
export function useScoreHold(busy: boolean): void {
  const desk = useDesk();
  const hold = desk?.hold;
  useEffect(() => {
    if (!hold || !busy) return undefined;
    const key = {};
    hold(key, true);
    return () => hold(key, false);
  }, [hold, busy]);
}

/** The scoreboard of a game in real time reads the match from its own line. `read` must keep its identity. */
export function useLiveView(read: () => unknown): void {
  const live = useDesk()?.live;
  useEffect(() => {
    if (!live) return undefined;
    live.read = read;
    return () => { if (live.read === read) live.read = null; };
  }, [live, read]);
}

/** A tap on somebody's name or face. Undefined without a desk, so nothing looks like a button there. */
export function useOpenPerson(): ((who: Person | string | null | undefined) => void) | undefined {
  const desk = useDesk();
  const open = useCallback((who: Person | string | null | undefined) => desk?.person(who), [desk]);
  return desk ? open : undefined;
}

/** A frame of the kit says where its picture begins, so that the lines of the chat stand on it and not on the players. */
export function usePicture(left: number, top: number): void {
  const store = useDesk()?.store;
  useEffect(() => {
    store?.setState({ corner: { left, top } });
    return () => store?.setState({ corner: null });
  }, [store, left, top]);
}
