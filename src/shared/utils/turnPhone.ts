import { Platform } from 'react-native';

type OrientationModule = typeof import('expo-screen-orientation');

let mod: OrientationModule | null | undefined;
/** expo-screen-orientation, or null where its native part is missing; never used on the web (a browser window has the shape it has, and the screens follow it). */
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

/** Can this device be turned by the app? */
export const canTurnPhone = (): boolean => orientationModule() !== null;

/** Long enough for the next screen (a match after its waiting room) to say that it wants the phone on its side too. */
const HANDOVER_MS = 250;
let upright: ReturnType<typeof setTimeout> | undefined;

/** Turns the phone on its side, or back upright (the rest of the app, app.json). A refused lock changes nothing: the screens work in both. */
export async function turnPhone(landscape: boolean): Promise<void> {
  clearTimeout(upright);
  const m = orientationModule();
  if (!m) return;
  try {
    await m.lockAsync(landscape ? m.OrientationLock.LANDSCAPE : m.OrientationLock.PORTRAIT_UP);
  } catch {
    // iOS may refuse a lock.
  }
}

/** For a screen that closes: upright again, unless the next screen turns the phone within a moment. So it does not turn back and forth between the two. */
export function uprightSoon(): void {
  clearTimeout(upright);
  upright = setTimeout(() => void turnPhone(false), HANDOVER_MS);
}
