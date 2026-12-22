import AsyncStorage from '@react-native-async-storage/async-storage';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** The home as it was last seen in the editor: a small luxury of the "my home" page. It lives in the phone's cache and may vanish; the page does without it then. */
const key = (userId: string) => `homes.photo.${userId}`;
const now = new Map<string, string>();
const WAIT_MS = 700;

export async function takeHomePhoto(gl: ExpoWebGLRenderingContext, userId: string): Promise<void> {
  try {
    const shot = await Promise.race([GLView.takeSnapshotAsync(gl, { format: 'jpeg', compress: 0.85 }), new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
    if (!shot) return;
    const uri = typeof shot.uri === 'string' ? shot.uri : shot.uri instanceof Blob ? URL.createObjectURL(shot.uri) : null;
    if (!uri) return;
    now.set(userId, uri);
    if (Platform.OS !== 'web') await AsyncStorage.setItem(key(userId), uri);
  } catch {
    // no picture this time
  }
}

export function useHomePhoto(userId: string, stamp: unknown): { uri: string | null; lost: () => void } {
  const [uri, setUri] = useState<string | null>(now.get(userId) ?? null);
  useEffect(() => {
    let alive = true;
    const had = now.get(userId);
    if (had) setUri(had);
    else
      AsyncStorage.getItem(key(userId)).then(
        (u) => alive && setUri(u),
        () => undefined,
      );
    return () => {
      alive = false;
    };
  }, [userId, stamp]);
  const lost = useCallback(() => {
    now.delete(userId);
    setUri(null);
  }, [userId]);
  return { uri, lost };
}
