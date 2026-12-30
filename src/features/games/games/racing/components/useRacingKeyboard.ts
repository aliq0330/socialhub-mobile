import { useEffect, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import type { HeldControls } from '../engine/input';

/** Keys of the web build: arrows / WASD, Space = drift, Shift or N = nitro. Writes the same `held` ref the touch pads write. */
type Held = Exclude<keyof HeldControls, 'wheel'>;
const KEYS: Record<string, Held> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  Space: 'drift',
  ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro',
};

export function useRacingKeyboard(held: MutableRefObject<HeldControls>, enabled: boolean): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return;
    const down = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (!k) return;
      held.current[k] = true;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (k) held.current[k] = false;
    };
    const blur = () => {
      for (const k of ['left', 'right', 'gas', 'brake', 'nitro', 'drift'] as const) held.current[k] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      blur();
    };
  }, [held, enabled]);
}
