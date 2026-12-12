import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BEST_KEY, improveBestTable, parseBestTable, type BestTable } from './engine/best';
import type { RaceResult } from './engine/race';
import type { QualityLevel } from './engine/quality';
import type { SteerSensitivity } from './engine/input';

/** Personal bests (this phone only). Storage failures never matter to the game. */
export function useRacingBests(): { table: BestTable; record: (key: string, result: RaceResult) => boolean } {
  const [table, setTable] = useState<BestTable>({});
  const ref = useRef(table);
  ref.current = table;
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(BEST_KEY)
      .then((raw) => alive && setTable(parseBestTable(raw)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const record = useCallback((key: string, result: RaceResult) => {
    const next = improveBestTable(ref.current, key, result);
    if (next.isNew) {
      setTable(next.table);
      ref.current = next.table;
      void AsyncStorage.setItem(BEST_KEY, JSON.stringify(next.table)).catch(() => {});
    }
    return next.isNew;
  }, []);
  return { table, record };
}

const PREFS_KEY = 'games.racing.prefs.v1';
export interface RacingPrefs {
  trackId: string;
  vehicleId: string;
  paint: number;
  laps: number;
  mode: string;
  quality: QualityLevel;
  sensitivity: SteerSensitivity;
}

/** The last choices of the setup screen and the steering sensitivity (this phone only). */
export function useRacingPrefs(defaults: RacingPrefs): [RacingPrefs, (patch: Partial<RacingPrefs>) => void] {
  const [prefs, setPrefs] = useState<RacingPrefs>(defaults);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(PREFS_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        const v = JSON.parse(raw) as Partial<RacingPrefs>;
        setPrefs((p) => ({ ...p, ...v }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const update = useCallback((patch: Partial<RacingPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      void AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  return [prefs, update];
}
