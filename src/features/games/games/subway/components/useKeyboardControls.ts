import { useEffect, useRef, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import type { HeldButtons, TapButton } from './SubwayControls';

/** Keys of the web version (a desk has no thumbs): arrows or A / D steer, Space or up jumps (and changes sides on the rail), Shift is the turbo. */
const HOLD: Record<string, keyof HeldButtons> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const TAP: Record<string, TapButton> = { Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', ShiftLeft: 'turbo', ShiftRight: 'turbo', Enter: 'turbo' };

/** Writes the same `held` ref the touch buttons write; a held key repeating does not jump again. Does nothing on phones, and nothing while `enabled` is false. */
export function useKeyboardControls(held: MutableRefObject<HeldButtons>, onTap: (button: TapButton) => void, enabled: boolean): void {
  const cb = useRef(onTap);
  cb.current = onTap;
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return;
    const down = (e: KeyboardEvent) => {
      const hold = HOLD[e.code];
      const tap = TAP[e.code];
      if (!hold && !tap) return;
      e.preventDefault();
      if (hold) held.current[hold] = true;
      else if (tap && !e.repeat) cb.current(tap);
    };
    const up = (e: KeyboardEvent) => {
      const hold = HOLD[e.code];
      if (hold) held.current[hold] = false;
    };
    const blur = () => {
      held.current.left = held.current.right = false;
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
