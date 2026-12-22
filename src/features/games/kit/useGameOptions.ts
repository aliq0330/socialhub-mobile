import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { defaultsOf, readOptions, type GameOption, type GameOptions, type OptionValue } from './options';

const key = (gameId: string) => `games.${gameId}.options.v1`;

/** One store for all games, so the settings sheet, the sounds and the picture of a game always agree. Kept on this phone only. */
const useStore = create<{ raw: Record<string, unknown>; put(gameId: string, value: unknown): void }>((set) => ({
  raw: {},
  put: (gameId, value) => set((s) => ({ raw: { ...s.raw, [gameId]: value } })),
}));

const asked = new Set<string>();

export interface OptionsHandle {
  options: GameOptions;
  set(patch: Record<string, OptionValue>): void;
  reset(): void;
}

export function useGameOptions(gameId: string, own: readonly GameOption[]): OptionsHandle {
  const raw = useStore((s) => s.raw[gameId]);
  const put = useStore((s) => s.put);
  useEffect(() => {
    if (asked.has(gameId)) return;
    asked.add(gameId);
    AsyncStorage.getItem(key(gameId))
      .then((text) => {
        // A change made before the file was read wins.
        if (text && useStore.getState().raw[gameId] === undefined) put(gameId, JSON.parse(text));
      })
      .catch(() => {});
  }, [gameId, put]);
  const options = useMemo(() => readOptions(raw, own), [raw, own]);
  const save = useCallback(
    (next: GameOptions) => {
      put(gameId, next);
      void AsyncStorage.setItem(key(gameId), JSON.stringify(next)).catch(() => {});
    },
    [gameId, put],
  );
  const set = useCallback((patch: Record<string, OptionValue>) => save({ ...readOptions(useStore.getState().raw[gameId], own), ...patch }), [gameId, own, save]);
  const reset = useCallback(() => save(defaultsOf(own)), [own, save]);
  return { options, set, reset };
}
