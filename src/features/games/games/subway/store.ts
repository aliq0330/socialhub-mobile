import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BEST_KEY, improveBest, parseBest, serializeBest } from './engine/best';
import type { RunResult } from './engine/session';
import { addRun, EMPTY_STATS, parseStats, STATS_KEY, type SubwayStats } from './engine/stats';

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

/** Run counters (this phone only): runs played and runs finished. Practice never counts. */
export function useSubwayStats(): { stats: SubwayStats; record: (result: RunResult) => void } {
  const [stats, setStats] = useState<SubwayStats>(EMPTY_STATS);
  const ref = useRef(stats);
  ref.current = stats;
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STATS_KEY)
      .then((raw) => alive && setStats(parseStats(raw)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const record = useCallback((result: RunResult) => {
    const next = addRun(ref.current, result);
    if (next === ref.current) return;
    ref.current = next;
    setStats(next);
    void AsyncStorage.setItem(STATS_KEY, JSON.stringify(next)).catch(() => {});
  }, []);
  return { stats, record };
}
