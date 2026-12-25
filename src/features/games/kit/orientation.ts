import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { canTurnPhone, turnPhone, uprightSoon } from '@/shared/utils/turnPhone';

import { useOptionsRead } from './useGameOptions';

/** Time the system needs to turn the screen after a lock, before a 3D view takes its size. */
const SETTLE_MS = 400;

/**
 * Turns the phone on its side while a match wants it, and back upright (the rest of the app) afterwards. A refused lock changes nothing.
 * false until the first turn has settled, so that a 3D view is built once and in its final size; `wide` null = not known yet.
 */
export function useTurned(wide: boolean | null): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (wide === null) return;
    if (!wide || !canTurnPhone()) { setReady(true); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let here = true;
    void turnPhone(true).then(() => { if (here) timer = setTimeout(() => setReady(true), SETTLE_MS); });
    return () => { here = false; clearTimeout(timer); uprightSoon(); };
  }, [wide]);
  return ready;
}

/** Does a match on the whole screen lie on its side now? Not in the store's fitting room, which gives the game only a part of the screen. */
export function useWide(fitting = false): boolean {
  const { width, height } = useWindowDimensions();
  return !fitting && width > height * 1.05;
}

/** The setting `hold` of a game, as the phone is held: false until its 3D view may be built. */
export function useHeld(gameId: string, hold: unknown, fitting = false): boolean {
  const read = useOptionsRead(gameId);
  return useTurned(!read ? null : hold === 'wide' && !fitting);
}
