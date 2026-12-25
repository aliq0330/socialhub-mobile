import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

type OrientationModule = typeof import('expo-screen-orientation');

let mod: OrientationModule | null | undefined;
/** expo-screen-orientation, or null where its native part is missing; never used on the web (a browser window has the shape it has, and the room follows it). */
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
    // iOS may refuse a lock; the room works in both orientations.
  }
}

/** A screen that closes over the room (a game table) turns the phone back itself; the room waits this long before it takes its own orientation again. */
const RETURN_MS = 700;

export interface RoomOrientation {
  /** Can the phone be turned from here? */
  available: boolean;
  /** Portrait to landscape and back. */
  toggle: () => void;
  /** Back to portrait before another screen opens over the room; the room is turned again when it has the focus back. */
  release: () => void;
}

/**
 * The room can be walked in portrait and in landscape. The rest of the app is portrait (app.json), so the phone is turned with a button in the room and turned
 * back when the room closes. `landscape` is what the screen shows now, `focused` whether the room is the screen on top.
 */
export function useRoomOrientation(landscape: boolean, focused: boolean): RoomOrientation {
  const available = orientationModule() !== null;
  const [wanted, setWanted] = useState(false);
  const away = useRef(false);

  const toggle = useCallback(() => {
    setWanted(!landscape);
    void lock(!landscape);
  }, [landscape]);
  const release = useCallback(() => {
    away.current = true;
    void lock(false);
  }, []);

  useEffect(() => {
    if (!focused || !away.current) return undefined;
    const timer = setTimeout(() => {
      away.current = false;
      if (wanted) void lock(true);
    }, RETURN_MS);
    return () => clearTimeout(timer);
  }, [focused, wanted]);
  useEffect(() => () => void lock(false), []);

  return { available, toggle, release };
}
