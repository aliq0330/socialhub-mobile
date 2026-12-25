import { useCallback, useEffect, useRef, useState } from 'react';

import { canTurnPhone, turnPhone, uprightSoon } from '../utils/turnPhone';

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
 * back when the room closes. `landscape` is what the screen shows now, `focused` whether the room is the screen on top, `begin` whether the room opens in
 * landscape by itself (the waiting rooms of games that are played so).
 */
export function useRoomOrientation(landscape: boolean, focused: boolean, begin = false): RoomOrientation {
  const available = canTurnPhone();
  const [wanted, setWanted] = useState(begin);
  const away = useRef(false);
  const first = useRef(true);

  const toggle = useCallback(() => {
    setWanted(!landscape);
    void turnPhone(!landscape);
  }, [landscape]);
  const release = useCallback(() => {
    away.current = true;
    void turnPhone(false);
  }, []);

  useEffect(() => {
    if (!focused || !away.current) return undefined;
    const timer = setTimeout(() => {
      away.current = false;
      if (wanted) void turnPhone(true);
    }, RETURN_MS);
    return () => clearTimeout(timer);
  }, [focused, wanted]);
  useEffect(() => {
    // how it opens, and again when that setting is changed in the room; otherwise the button decides
    if (first.current && !begin) { first.current = false; return; }
    first.current = false;
    setWanted(begin);
    void turnPhone(begin);
  }, [begin]);
  useEffect(() => uprightSoon, []);

  return { available, toggle, release };
}
