import { useEffect } from 'react';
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

/** Turns the phone on its side while a match wants it, and back upright (the rest of the app) afterwards. A refused lock changes nothing. */
export function useTurned(wide: boolean): void {
  useEffect(() => {
    const m = orientationModule();
    if (!m || !wide) return;
    m.lockAsync(m.OrientationLock.LANDSCAPE).catch(() => undefined);
    return () => { m.lockAsync(m.OrientationLock.PORTRAIT_UP).catch(() => undefined); };
  }, [wide]);
}
