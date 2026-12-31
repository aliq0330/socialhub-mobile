import { useEffect } from 'react';

import { msLeft } from '../engine/sync';
import type { MatchKit } from './useMatchKit';

/** The last five seconds of my time are heard, unless the player switched it off (`countdown`). Sets its own timers: the view is not drawn for it. */
export function useTicking(kit: Pick<MatchKit<'tick'>, 'audio' | 'options'>, deadline: string | null, offset: number): void {
  const { audio } = kit;
  const on = kit.options.countdown === true;
  useEffect(() => {
    if (!on || deadline === null) return undefined;
    const left = msLeft(deadline, offset, Date.now()) ?? 0;
    const timers = [5, 4, 3, 2, 1].filter((s) => left > s * 1000).map((s) => setTimeout(() => audio.play('tick', { volume: s === 1 ? 1 : 0.7, rate: s === 1 ? 1.2 : 1 }), left - s * 1000));
    return () => timers.forEach(clearTimeout);
  }, [on, deadline, offset, audio]);
}
