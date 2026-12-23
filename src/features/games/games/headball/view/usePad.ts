import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { fromSaved, mirrored, toSaved, type PadArea, type Places, type SavedPlaces } from '../pad';

/** The player's own places of the buttons, one set for each way to hold the phone. Kept on this phone only. */
const KEY = 'games.headball.pad.v1';
type Shape = 'wide' | 'upright';
type All = Partial<Record<Shape, SavedPlaces | null>>;
const useStore = create<{ all: All; put(all: All): void }>((set) => ({ all: {}, put: (all) => set({ all }) }));

let asked = false;
function load(): void {
  if (asked) return;
  asked = true;
  AsyncStorage.getItem(KEY).then((text) => {
    const v: unknown = text ? JSON.parse(text) : null;
    // A change made before the file was read wins.
    if (v && typeof v === 'object') useStore.getState().put({ ...(v as All), ...useStore.getState().all });
  }).catch(() => {});
}

export function usePad(area: PadArea | null, swap: boolean): { places: Places | null; move(p: Places): void; reset(): void } {
  const all = useStore((s) => s.all);
  useEffect(load, []);
  const shape: Shape = area?.wide ? 'wide' : 'upright';
  const own = all[shape];
  // `area` is made new in every render: its numbers decide.
  const { w = 0, h = 0, u = 0 } = area ?? {};
  const places = useMemo(() => {
    if (w <= 0) return null;
    const a: PadArea = { w, h, u, wide: shape === 'wide' };
    const p = fromSaved(own, a);
    return swap ? mirrored(p, a) : p;
  }, [own, w, h, u, shape, swap]);
  const keep = useCallback((v: SavedPlaces | null) => {
    const next = { ...useStore.getState().all, [shape]: v };
    useStore.getState().put(next);
    void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, [shape]);
  const move = useCallback((p: Places) => {
    const a: PadArea = { w, h, u, wide: shape === 'wide' };
    keep(toSaved(swap ? mirrored(p, a) : p, a));
  }, [keep, w, h, u, shape, swap]);
  const reset = useCallback(() => keep(null), [keep]);
  return { places, move, reset };
}
