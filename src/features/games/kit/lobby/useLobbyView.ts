import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect } from 'react';
import { create } from 'zustand';

export type LobbyLook = 'hall' | 'list';
const KEY = 'games.lobby.view.v1';
const useStore = create<{ view: LobbyLook }>(() => ({ view: 'list' }));
let asked = false;

/** The room page every game shares, or the game's 3D room to walk about in: chosen once for every game, kept on this phone. */
export function useLobbyView(): [LobbyLook, (view: LobbyLook) => void] {
  useEffect(() => {
    if (asked) return;
    asked = true;
    AsyncStorage.getItem(KEY).then((v) => { if (v === 'hall') useStore.setState({ view: 'hall' }); }).catch(() => {});
  }, []);
  const set = useCallback((view: LobbyLook) => { useStore.setState({ view }); void AsyncStorage.setItem(KEY, view).catch(() => {}); }, []);
  return [useStore((s) => s.view), set];
}
