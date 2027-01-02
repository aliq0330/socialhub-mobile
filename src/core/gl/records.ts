import AsyncStorage from '@react-native-async-storage/async-storage';

import { recordFrom, type ViewRecord } from './spent';

const KEY = 'gl.view.v1.';
/** So many looks stay on the phone. */
const KEPT = 40;

const keys = async (): Promise<string[]> => (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(KEY)).sort((a, b) => Number(b.slice(KEY.length)) - Number(a.slice(KEY.length)));

/** Every look has a place of its own, so a match can be kept while it runs and is not lost when the app is closed from outside. */
export const keepRecord = (r: ViewRecord): Promise<void> => AsyncStorage.setItem(`${KEY}${r.at}`, JSON.stringify(r)).catch(() => undefined);

export async function tidyRecords(): Promise<void> {
  try { const old = (await keys()).slice(KEPT); if (old.length > 0) await AsyncStorage.multiRemove(old); } catch { /* the next one tries again */ }
}

/** The looks at 3D views kept on this phone, the last one first. Nothing of it is sent. */
export async function readRecords(): Promise<ViewRecord[]> {
  const found = await AsyncStorage.multiGet((await keys()).slice(0, KEPT));
  return found.map(([, text]) => recordFrom(text)).filter((r): r is ViewRecord => r !== null);
}
