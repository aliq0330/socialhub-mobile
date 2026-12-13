import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

type OrientationModule = typeof import('expo-screen-orientation');

let mod: OrientationModule | null | undefined;
/**
 * expo-screen-orientation, or null where its native part is missing (an app binary built before it was added): the race then
 * simply stays in the phone's orientation. Not used on the web (browsers lock only in full screen).
 */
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
    // iOS may refuse a lock (docs: "lockAsync may have no effect"); the race screens work in both orientations.
  }
}

/** Time the system needs to turn the screen after a lock, before the 3D view takes its size. */
const SETTLE_MS = 400;

/**
 * Turns the phone to landscape (or portrait) while a race runs (`active`; Racing phase 7) and back to portrait otherwise, the rest
 * of the app being portrait (app.json). Returns false from the moment a race becomes active until its lock has settled, so the 3D
 * view is built in the final orientation. Every failure is ignored: the race also works in the orientation the phone is in.
 */
export function useRaceOrientation(active: boolean, landscape: boolean): boolean {
  const none = orientationModule() === null;
  const want = active && landscape;
  // The lock (true = landscape) that has settled last; null while a lock is under way.
  const [settled, setSettled] = useState<boolean | null>(null);
  useEffect(() => {
    if (none) return undefined;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setSettled(null);
    void lock(want).then(() => {
      timer = setTimeout(() => {
        if (alive) setSettled(want);
      }, SETTLE_MS);
    });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [want, none]);
  useEffect(() => () => void lock(false), []);
  // Once the race's 3D view is built, a toggle does not tear it down (it follows the new buffer size).
  const [built, setBuilt] = useState(false);
  const ready = settled === want;
  useEffect(() => {
    if (!active) setBuilt(false);
    else if (ready) setBuilt(true);
  }, [active, ready]);
  return none || (active && built) || ready;
}
