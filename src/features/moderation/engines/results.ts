import AsyncStorage from '@react-native-async-storage/async-storage';

import { WAYS, rowsFrom, type Row, type Way } from './meter';

const KEY = 'engine-trial.v1';
export type Results = Partial<Record<Way, readonly Row[]>>;

/** What was measured on this phone; stays on it. */
export async function readResults(): Promise<Results> {
  const out: Results = {};
  for (const way of WAYS) {
    const m = rowsFrom((await AsyncStorage.getItem(`${KEY}.${way}`).catch(() => null)) ?? '');
    if (m) out[m.way] = m.rows;
  }
  return out;
}
export const keepResult = (way: Way, rows: readonly Row[]): Promise<void> => AsyncStorage.setItem(`${KEY}.${way}`, JSON.stringify({ way, rows })).catch(() => undefined);
