import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { fromSaved, groundOf, mirrored, rectsOf, stickArea, STICK, toSaved, type Ground, type Insets, type KeyPlan, type Places, type Rect, type SavedPlaces } from './keys';

/** The player's own places of the keys, per game and one set for each way to hold the phone. Kept on this phone only. */
type Shape = 'wide' | 'upright';
type All = Partial<Record<Shape, SavedPlaces | null>>;
const fileOf = (gameId: string) => `games.${gameId}.keys.v1`;
/** Kafa Topu had its own file before every game could be arranged; the places in it are the same. */
const OLD: Readonly<Record<string, string>> = { headball: 'games.headball.pad.v1' };

const useStore = create<{ games: Record<string, All>; put(gameId: string, all: All): void }>((set) => ({ games: {}, put: (gameId, all) => set((s) => ({ games: { ...s.games, [gameId]: all } })) }));

const asked = new Set<string>();
function load(gameId: string): void {
  if (asked.has(gameId)) return;
  asked.add(gameId);
  void (async () => {
    const text = (await AsyncStorage.getItem(fileOf(gameId))) ?? (OLD[gameId] ? await AsyncStorage.getItem(OLD[gameId]) : null);
    const v: unknown = text ? JSON.parse(text) : null;
    // A change made before the file was read wins.
    if (v && typeof v === 'object') useStore.getState().put(gameId, { ...(v as All), ...useStore.getState().games[gameId] });
  })().catch(() => {});
}

export interface KeyDesk {
  ground: Ground;
  places: Places;
  /** The keys on the screen. */
  at: Readonly<Record<string, Rect>>;
  /** Where the stick is found by a thumb; null for a game without one. */
  stick: { size: number; area: Rect; rest: { x: number; y: number } } | null;
  move(p: Places): void;
  reset(): void;
}

/** The keys of a game for a screen, the way the player arranged them. */
export function useKeyPlaces(gameId: string, plan: KeyPlan, screen: { width: number; height: number }, insets: Insets, options: Readonly<Record<string, unknown>>): KeyDesk {
  const all = useStore((s) => s.games[gameId]);
  useEffect(() => load(gameId), [gameId]);
  const { width, height } = screen;
  const { top, bottom, left, right } = insets;
  const large = options.buttons === 'large';
  const swap = options.swap === true;
  const hidden = plan.hide?.(options).join() ?? '';
  const own = all?.[width > height ? 'wide' : 'upright'];
  const shown = useMemo(() => {
    const ground = groundOf(plan, Math.max(1, width), Math.max(1, height), { top, bottom, left, right }, large, hidden.split(','));
    const p = fromSaved(ground, own);
    const places = swap ? mirrored(ground, p) : p;
    const at = rectsOf(ground, places);
    return { ground, places, at, stick: at[STICK] ? { size: at[STICK].w, ...stickArea(ground, at[STICK], { w: width, h: height }) } : null };
  }, [plan, width, height, top, bottom, left, right, large, hidden, swap, own]);
  const keep = useCallback((v: SavedPlaces | null) => {
    const [before, shape] = [useStore.getState().games[gameId], shown.ground.wide ? 'wide' as const : 'upright' as const];
    // a key that is hidden just now keeps its place
    const next = { ...before, [shape]: v && { ...before?.[shape], ...v } };
    useStore.getState().put(gameId, next);
    void AsyncStorage.setItem(fileOf(gameId), JSON.stringify(next)).catch(() => {});
  }, [gameId, shown.ground.wide]);
  const move = useCallback((p: Places) => keep(toSaved(shown.ground, swap ? mirrored(shown.ground, p) : p)), [keep, shown.ground, swap]);
  const reset = useCallback(() => keep(null), [keep]);
  return useMemo(() => ({ ...shown, move, reset }), [shown, move, reset]);
}
