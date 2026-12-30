import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement, useEffect, type ComponentType } from 'react';
import { create } from 'zustand';

import { useGameHistory } from './gameQueries';

const KEY = 'games.played-alone';
/** Whether a game was opened alone on this phone (the server only knows matches between people); null until it was read. */
const useAlone = create<{ played: boolean | null }>(() => ({ played: null }));

/** Called by every game that is played alone (`started`: a match runs): the first step "play a game" is done. */
export function useMarkPlayed(started: boolean): void {
  useEffect(() => {
    if (!started || useAlone.getState().played) return;
    useAlone.setState({ played: true });
    void AsyncStorage.setItem(KEY, '1').catch(() => undefined);
  }, [started]);
}

/** A race played alone on its own screen. */
export function withPlayed<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  function Played(props: P) {
    useMarkPlayed(true);
    return createElement(Component, props);
  }
  return Played;
}

/** Have I ever played? null while that is not known. */
export function useHasPlayed(): boolean | null {
  const alone = useAlone((s) => s.played);
  const history = useGameHistory();
  useEffect(() => {
    if (alone !== null) return;
    const read = (v: string | null) => useAlone.setState((s) => (s.played === null ? { played: v !== null } : s));
    AsyncStorage.getItem(KEY).then(read, () => read(null));
  }, [alone]);
  if (alone) return true;
  return alone === null || !history.data ? null : history.data.length > 0;
}
