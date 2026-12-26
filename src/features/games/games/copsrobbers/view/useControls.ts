import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';

import type { Input } from '../../../kit/arena/types';
import { BTN } from '../engine/sim';

import { createLook, type Look } from './look';

/** Stick, buttons and the look. A very short tap still counts for a few steps, so that no dive is lost between two pictures. */
export function useControls(on: boolean, follow: boolean, speed: number, runs: 'hold' | 'always' | 'edge') {
  const followed = useRef(follow);
  followed.current = follow;
  const look = useRef<Look | null>(null);
  look.current ??= createLook(() => followed.current);
  const how = useRef(runs);
  how.current = runs;
  const ref = useRef({ x: 0, y: 0, held: 0, until: new Map<number, number>(), keys: new Set<string>() });
  const press = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 75); } else { k.held &= ~bit; /* one thumb has all the buttons: whoever lets go of Run to jump or to catch is still running then */ if (bit === BTN.run) k.until.set(bit, Date.now() + 380); }
  }, []);
  const stick = useCallback((x: number, y: number) => { ref.current.x = x; ref.current.y = y; }, []);
  const drag = useCallback((dx: number, dy: number) => look.current!.drag(-dx * 0.0066 * speed, dy * 0.0042 * speed), [speed]);
  const read = useCallback((): Input => {
    const k = ref.current;
    let [x, y] = [k.x, k.y];
    if (k.keys.size) {
      const h = (c: string) => (k.keys.has(c) ? 1 : 0);
      x = h('KeyD') - h('KeyA'); // i18n-ignore: key codes
      y = h('KeyS') - h('KeyW'); // i18n-ignore: key codes
      const n = Math.hypot(x, y) || 1;
      x /= n; y /= n;
      const [tx, ty] = [h('ArrowRight') - h('ArrowLeft'), h('ArrowDown') - h('ArrowUp')]; // i18n-ignore: key codes
      if (tx || ty) look.current!.drag(-tx * 0.045, ty * 0.02);
    }
    let b = k.held;
    const now = Date.now();
    for (const [bit, until] of k.until) if (until > now) b |= bit; else k.until.delete(bit);
    const push = Math.hypot(x, y);
    if (how.current === 'always' || (how.current === 'edge' && push > 0.93)) b |= BTN.run;
    const [mx, mz] = look.current!.stick(x, y);
    return [Math.round(mx * 100), Math.round(mz * 100), b];
  }, []);
  // with a keyboard: WASD walks, arrows or the mouse look, space jumps, shift runs, E or F catches and slides, Q is the whistle and the smoke
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { Space: BTN.jump, ShiftLeft: BTN.run, ShiftRight: BTN.run, KeyE: BTN.main, KeyF: BTN.main, KeyQ: BTN.use };
    const move = /^(Arrow|Key[WASD]$)/;
    const key = (down: boolean) => (e: KeyboardEvent) => {
      const bit = map[e.code];
      if (bit !== undefined) { e.preventDefault(); if (!e.repeat) press(bit, down); } else if (move.test(e.code)) { e.preventDefault(); if (down) ref.current.keys.add(e.code); else ref.current.keys.delete(e.code); }
    };
    const [d, u] = [key(true), key(false)];
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    const k = ref.current;
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); k.keys.clear(); k.held = 0; };
  }, [on, press]);
  return useMemo(() => ({ look: look.current!, press, stick, drag, read }), [press, stick, drag, read]);
}
