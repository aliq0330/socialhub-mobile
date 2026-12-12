import { useEffect, useRef, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import type { HeldButtons } from './SubwayControls';

/** Keys of the web version (a desk has no thumbs): arrows or WASD hold, Space jumps, Shift or F flips. */
const HOLD: Record<string, keyof HeldButtons> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'boost', KeyW: 'boost',
  ArrowDown: 'brake', KeyS: 'brake',
};

/**
 * Keyboard play on the web build. Writes the same `held` ref the touch buttons write; jump / flip fire once per key press
 * (a held key repeating does not jump again). Does nothing on phones, and nothing while `enabled` is false.
 */
export function useKeyboardControls(held: MutableRefObject<HeldButtons>, onJump: () => void, onFlip: () => void, enabled: boolean): void {
  const cb = useRef({ onJump, onFlip });
  cb.current = { onJump, onFlip };
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return;
    const down = (e: KeyboardEvent) => {
      const hold = HOLD[e.code];
      if (hold) {
        held.current[hold] = true;
        e.preventDefault();
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Space') {
        cb.current.onJump();
        e.preventDefault();
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF') {
        cb.current.onFlip();
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      const hold = HOLD[e.code];
      if (hold) held.current[hold] = false;
    };
    const blur = () => {
      held.current.left = held.current.right = held.current.boost = held.current.brake = false;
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
