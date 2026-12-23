import AsyncStorage from '@react-native-async-storage/async-storage';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** The home as it was last seen in the editor: a small luxury of the "my home" page. It lives in the phone's cache and may vanish; the page does without it then. */
const key = (userId: string) => `homes.photo.${userId}`;
const now = new Map<string, string>();
const waiting = new Set<() => void>();
const listen = (tell: () => void) => {
  waiting.add(tell);
  return () => void waiting.delete(tell);
};
const WAIT_MS = 700;

/** The picture just drawn, as a file (web: a link to it that lives as long as the page). */
export async function pictureOf(gl: ExpoWebGLRenderingContext): Promise<string | null> {
  try {
    const { uri } = await GLView.takeSnapshotAsync(gl, { format: 'jpeg', compress: 0.85 });
    return typeof uri === 'string' ? uri : uri instanceof Blob ? URL.createObjectURL(uri) : null;
  } catch {
    return null;
  }
}

/** Keeps the picture of the home. Holds nobody up for long: a late picture is still kept, and without one the page is as before. */
export async function keepHomePhoto(photo: Promise<string | null>, userId: string): Promise<void> {
  const kept = photo.then(async (uri) => {
    if (!uri) return;
    now.set(userId, uri);
    waiting.forEach((tell) => tell());
    if (Platform.OS !== 'web') await AsyncStorage.setItem(key(userId), uri).catch(() => undefined);
  });
  await Promise.race([kept, new Promise((r) => setTimeout(r, WAIT_MS))]);
}

export function useHomePhoto(userId: string): { uri: string | null; lost: () => void } {
  const uri = useSyncExternalStore(listen, () => now.get(userId) ?? null);
  useEffect(() => {
    if (now.has(userId)) return;
    AsyncStorage.getItem(key(userId)).then(
      (had) => {
        if (!had || now.has(userId)) return;
        now.set(userId, had);
        waiting.forEach((tell) => tell());
      },
      () => undefined,
    );
  }, [userId]);
  const lost = useCallback(() => {
    now.delete(userId);
    waiting.forEach((tell) => tell());
  }, [userId]);
  return { uri, lost };
}
