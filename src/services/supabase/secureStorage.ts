import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Session storage for Supabase Auth. Tokens go to the iOS Keychain / Android Keystore through
 * expo-secure-store. SecureStore values should stay under ~2 KB and a session can exceed that,
 * so a value is split into numbered chunks. Where SecureStore is unavailable, AsyncStorage is used.
 */

const CHUNK_SIZE = 1800;
const countKey = (key: string) => `${key}.chunks`;
const chunkKey = (key: string, index: number) => `${key}.${index}`;

let secureAvailable: Promise<boolean> | null = null;
function isSecureAvailable(): Promise<boolean> {
  secureAvailable ??= SecureStore.isAvailableAsync().catch(() => false);
  return secureAvailable;
}

async function removeSecure(key: string): Promise<void> {
  const rawCount = await SecureStore.getItemAsync(countKey(key));
  const count = rawCount ? Number.parseInt(rawCount, 10) : 0;
  for (let i = 0; i < count; i += 1) await SecureStore.deleteItemAsync(chunkKey(key, i));
  await SecureStore.deleteItemAsync(countKey(key));
}

export const authStorage = {
  async getItem(key: string): Promise<string | null> {
    if (!(await isSecureAvailable())) return AsyncStorage.getItem(key);
    const rawCount = await SecureStore.getItemAsync(countKey(key));
    if (!rawCount) return null;
    const count = Number.parseInt(rawCount, 10);
    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(chunkKey(key, i));
      if (part === null) return null; // Incomplete value: treat as signed out rather than parse garbage.
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    if (!(await isSecureAvailable())) {
      await AsyncStorage.setItem(key, value);
      return;
    }
    await removeSecure(key);
    const chunks = value.match(new RegExp(`.{1,${CHUNK_SIZE}}`, 'gs')) ?? [''];
    for (let i = 0; i < chunks.length; i += 1) await SecureStore.setItemAsync(chunkKey(key, i), chunks[i] ?? '');
    await SecureStore.setItemAsync(countKey(key), String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    if (!(await isSecureAvailable())) {
      await AsyncStorage.removeItem(key);
      return;
    }
    await removeSecure(key);
  },
};
