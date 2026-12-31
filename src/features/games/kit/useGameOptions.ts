import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { useWear, useWorn } from '@/features/rewards';

import { SHOPS } from '../shop/catalog';
import { victoryShow } from '../shop/victory';
import { defaultsOf, readOptions, type GameOption, type GameOptions, type OptionValue } from './options';

const key = (gameId: string) => `games.${gameId}.options.v1`;

/** One store for all games, so the settings sheet, the sounds and the picture of a game always agree. Kept on this phone only. */
const useStore = create<{ raw: Record<string, unknown>; /** Games whose file was read (or could not be). */ read: Record<string, true>; put(gameId: string, value: unknown): void; done(gameId: string): void }>((set) => ({
  raw: {},
  read: {},
  done: (gameId) => set((s) => ({ read: { ...s.read, [gameId]: true } })),
  put: (gameId, value) => set((s) => ({ raw: { ...s.raw, [gameId]: value } })),
}));

const asked = new Set<string>();
function load(gameId: string): void {
  if (asked.has(gameId)) return;
  asked.add(gameId);
  const { put, done } = useStore.getState();
  AsyncStorage.getItem(key(gameId))
    .then((text) => {
      // A change made before the file was read wins.
      if (text && useStore.getState().raw[gameId] === undefined) put(gameId, JSON.parse(text));
    })
    .catch(() => {})
    .finally(() => done(gameId));
}

/** For a game whose first moment already depends on a setting: false until this phone's settings of the game were read. */
export function useOptionsRead(gameId: string): boolean {
  useEffect(() => load(gameId), [gameId]);
  return useStore((s) => s.read[gameId] === true);
}

/** Is this value of a setting a look from the game's store (and not one of its free choices)? */
const isStoreLook = (gameId: string, slot: string, value: string): boolean =>
  slot === 'victory' ? victoryShow(gameId, value) !== null : SHOPS[gameId]?.slots.some((s) => s.slot === slot && s.items[value] !== undefined) === true;

export interface OptionsHandle {
  gameId: string;
  options: GameOptions;
  set(patch: Record<string, OptionValue>): void;
  reset(): void;
}

const NOTHING_OWN: readonly GameOption[] = [];
/** The shared options of a game (picture, movement) for the parts of it that need none of its own. */
export const usePictureOptions = (gameId: string): OptionsHandle => useGameOptions(gameId, NOTHING_OWN);

export function useGameOptions(gameId: string, own: readonly GameOption[]): OptionsHandle {
  const raw = useStore((s) => s.raw[gameId]);
  const put = useStore((s) => s.put);
  useEffect(() => load(gameId), [gameId]);
  // What I wear from the store lies over the free choice of the same name; the free one stays kept below it.
  const worn = useWorn(gameId);
  const { wear, takeOff } = useWear(gameId);
  const options = useMemo(() => ({ ...readOptions(raw, own), ...worn }) as GameOptions, [raw, own, worn]);
  const save = useCallback(
    (next: GameOptions) => {
      put(gameId, next);
      void AsyncStorage.setItem(key(gameId), JSON.stringify(next)).catch(() => {});
    },
    [gameId, put],
  );
  const set = useCallback(
    (patch: Record<string, OptionValue>) => {
      const free: Record<string, OptionValue> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (typeof v === 'string' && isStoreLook(gameId, k, v)) {
          void wear(k, v);
          continue;
        }
        if (worn[k] !== undefined) void takeOff(k);
        free[k] = v;
      }
      if (Object.keys(free).length > 0) save({ ...readOptions(useStore.getState().raw[gameId], own), ...free });
    },
    [gameId, own, save, worn, wear, takeOff],
  );
  const reset = useCallback(() => {
    for (const k of Object.keys(worn)) void takeOff(k);
    save(defaultsOf(own));
  }, [own, save, worn, takeOff]);
  // the same object as long as nothing changed: the settings sheet and everything made from it are then not made again with every change of the view
  return useMemo(() => ({ gameId, options, set, reset }), [gameId, options, set, reset]);
}
