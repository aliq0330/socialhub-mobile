import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { BEST_KEY, improveBest, parseBest, serializeBest } from './engine/best';
import type { RunResult } from './engine/session';

/** The best time lives on this phone only (AsyncStorage). Storage failures never matter to the game. */
export async function readBest(): Promise<number | null> {
  try {
    return parseBest(await AsyncStorage.getItem(BEST_KEY));
  } catch {
    return null;
  }
}

export function useSubwayBest(): { best: number | null; record: (result: RunResult) => boolean } {
  const [best, setBest] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    void readBest().then((v) => alive && setBest(v));
    return () => {
      alive = false;
    };
  }, []);
  /** Returns true when the result is a new best (and stores it). */
  const record = useCallback(
    (result: RunResult): boolean => {
      const next = improveBest(best, result);
      if (next.isNew && next.best !== null) {
        setBest(next.best);
        void AsyncStorage.setItem(BEST_KEY, serializeBest(next.best)).catch(() => {});
      }
      return next.isNew;
    },
    [best],
  );
  return { best, record };
}
