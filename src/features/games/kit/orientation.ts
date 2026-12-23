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

/** Time the system needs to turn the screen after a lock, before a 3D view takes its size. */
const SETTLE_MS = 400;

/**
 * Turns the phone on its side while a match wants it, and back upright (the rest of the app) afterwards. A refused lock changes nothing.
 * false until the first turn has settled, so that a 3D view is built once and in its final size; `wide` null = not known yet.
 */
export function useTurned(wide: boolean | null): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const m = orientationModule();
    if (wide === null) return;
    if (!m || !wide) { setReady(true); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let here = true;
    m.lockAsync(m.OrientationLock.LANDSCAPE).catch(() => undefined).finally(() => { if (here) timer = setTimeout(() => setReady(true), SETTLE_MS); });
    return () => { here = false; clearTimeout(timer); m.lockAsync(m.OrientationLock.PORTRAIT_UP).catch(() => undefined); };
  }, [wide]);
  return ready;
}
