import AsyncStorage from '@react-native-async-storage/async-storage';

import { isServerUrl, setSavedServerUrl } from './config.ts';

const KEY = 'okey:serverUrl:v1';

/** Reads the address saved on this phone into `config.ts`. Failures are ignored (the default then applies). */
export async function loadServerUrl(): Promise<void> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    setSavedServerUrl(v);
  } catch { /* storage not available */ }
}

/** Saves a new address (null = back to the default). Returns false for an address that is not a WebSocket address. */
export async function saveServerUrl(v: string | null): Promise<boolean> {
  if (v !== null && !isServerUrl(v)) return false;
  setSavedServerUrl(v);
  try {
    if (v === null) await AsyncStorage.removeItem(KEY); else await AsyncStorage.setItem(KEY, v.trim());
  } catch { /* kept for this run only */ }
  return true;
}
