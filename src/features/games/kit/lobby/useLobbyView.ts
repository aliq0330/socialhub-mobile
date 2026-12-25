import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect } from 'react';
import { create } from 'zustand';

export type LobbyLook = 'hall' | 'list';
const KEY = 'games.lobby.view.v1';
const useStore = create<{ view: LobbyLook }>(() => ({ view: 'hall' }));
let asked = false;

/** The 3D room or the list: chosen once for every game, kept on this phone. */
export function useLobbyView(): [LobbyLook, (view: LobbyLook) => void] {
  useEffect(() => {
    if (asked) return;
    asked = true;
    AsyncStorage.getItem(KEY).then((v) => { if (v === 'list') useStore.setState({ view: 'list' }); }).catch(() => {});
  }, []);
  const set = useCallback((view: LobbyLook) => { useStore.setState({ view }); void AsyncStorage.setItem(KEY, view).catch(() => {}); }, []);
  return [useStore((s) => s.view), set];
}
