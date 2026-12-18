import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

type OrientationModule = typeof import('expo-screen-orientation');

let mod: OrientationModule | null | undefined;
/** expo-screen-orientation, or null where its native part is missing; never used on the web (browsers lock only in full screen). */
function orientationModule(): OrientationModule | null {
  if (Platform.OS === 'web') return null;
  if (mod === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('expo-screen-orientation') as OrientationModule;
    } catch {
      mod = null;
    }
  }
  return mod;
}

async function lock(landscape: boolean): Promise<void> {
  const m = orientationModule();
  if (!m) return;
  try {
    await m.lockAsync(landscape ? m.OrientationLock.LANDSCAPE : m.OrientationLock.PORTRAIT_UP);
  } catch {
    // iOS may refuse a lock; the match also works in portrait.
  }
}

/** Time the system needs to turn the screen after a lock, before the 3D view takes its size. */
const SETTLE_MS = 400;

/**
 * Turns the phone to landscape while the match screen is open and back to portrait (the rest of the app) when it closes. Returns
 * false until the turn has settled, so the 3D view is built once in its final size. Every failure is ignored.
 */
export function useLandscape(): boolean {
  const none = orientationModule() === null;
  const [ready, setReady] = useState(none);
  useEffect(() => {
    if (none) return undefined;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void lock(true).then(() => {
      timer = setTimeout(() => alive && setReady(true), SETTLE_MS);
    });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      void lock(false);
    };
  }, [none]);
  return ready;
}
