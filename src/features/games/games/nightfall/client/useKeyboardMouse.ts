import { useEffect, useRef, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import { BTN } from '../engine/movement.ts';
import { SLOT } from '../engine/protocol.ts';
import { addLook, press, type InputState } from './input.ts';

/**
 * Keyboard and mouse in a browser: WASD, mouse look with pointer lock, left button fires, right button aims, wheel / Q / number
 * keys pick the weapon, Space jumps, Ctrl or C crouches, Shift sprints, R reloads, E plants / defuses / picks up, G drops, B opens
 * the buy menu, Tab shows the scoreboard, Esc releases the mouse and opens the pause menu. Nothing happens on phones.
 */
export interface KeyboardMouseOptions {
  /** Element that takes the pointer lock (the stage). */
  target: MutableRefObject<unknown>;
  enabled: boolean;
  /** Mouse speed (radians per pixel) for the current zoom. */
  sensitivity: () => number;
  invertY: boolean;
  holdToAim: boolean;
  onBuy: () => void;
  onScoreboard: (show: boolean) => void;
  onPause: () => void;
  onDrop: () => void;
}

const KEY_BUTTON: Record<string, number> = {
  Space: BTN.JUMP,
  ControlLeft: BTN.CROUCH,
  ControlRight: BTN.CROUCH,
  KeyC: BTN.CROUCH,
  ShiftLeft: BTN.SPRINT,
  ShiftRight: BTN.SPRINT,
  KeyR: BTN.RELOAD,
  KeyE: BTN.USE,
  KeyF: BTN.USE,
};

const KEY_SLOT: Record<string, number> = { Digit1: SLOT.PRIMARY, Digit2: SLOT.SECONDARY, Digit3: SLOT.KNIFE, Digit4: SLOT.HE, Digit5: SLOT.SMOKE, Digit6: SLOT.BOMB };

export function useKeyboardMouse(input: MutableRefObject<InputState>, o: KeyboardMouseOptions): void {
  const opts = useRef(o);
  opts.current = o;
  useEffect(() => {
    if (Platform.OS !== 'web' || !o.enabled || typeof document === 'undefined') return undefined;
    const keys = new Set<string>();
    let lastSlot: number = SLOT.SECONDARY;
    const el = () => opts.current.target.current as HTMLElement | null;
    const locked = () => document.pointerLockElement !== null && document.pointerLockElement === el();
    const updateMove = () => {
      const i = input.current;
      i.moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      i.moveY = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    };
    const typing = (e: Event) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.code === 'Tab') {
        e.preventDefault();
        opts.current.onScoreboard(true);
        return;
      }
      if (e.code === 'Escape') {
        opts.current.onPause();
        return;
      }
      if (e.repeat) return;
      keys.add(e.code);
      updateMove();
      const b = KEY_BUTTON[e.code];
      if (b !== undefined) {
        press(input.current, b, true);
        if (e.code === 'Space' || e.code.startsWith('Control')) e.preventDefault();
      }
      const slot = KEY_SLOT[e.code];
      if (slot !== undefined) {
        lastSlot = input.current.slot >= 0 ? input.current.slot : lastSlot;
        input.current.slot = slot;
      }
      if (e.code === 'KeyQ') input.current.slot = lastSlot;
      if (e.code === 'KeyG') opts.current.onDrop();
      if (e.code === 'KeyB') opts.current.onBuy();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        opts.current.onScoreboard(false);
        return;
      }
      keys.delete(e.code);
      updateMove();
      const b = KEY_BUTTON[e.code];
      if (b !== undefined) press(input.current, b, false);
    };
    const move = (e: MouseEvent) => {
      if (!locked()) return;
      const k = opts.current.sensitivity();
      addLook(input.current, -e.movementX * k, -e.movementY * k * (opts.current.invertY ? -1 : 1));
    };
    const mouseDown = (e: MouseEvent) => {
      const target = el();
      if (!locked()) {
        // The first click on the view only captures the mouse.
        if (target && (e.target === target || target.contains(e.target as Node))) void target.requestPointerLock?.();
        return;
      }
      if (e.button === 0) press(input.current, BTN.FIRE, true);
      if (e.button === 2) {
        if (opts.current.holdToAim) press(input.current, BTN.AIM, true);
        else input.current.aimToggle = !input.current.aimToggle;
      }
      if (e.button === 1) press(input.current, BTN.ALT, true);
    };
    const mouseUp = (e: MouseEvent) => {
      if (e.button === 0) press(input.current, BTN.FIRE, false);
      if (e.button === 2) press(input.current, BTN.AIM, false);
      if (e.button === 1) press(input.current, BTN.ALT, false);
    };
    const wheel = (e: WheelEvent) => {
      if (!locked()) return;
      input.current.cycle = e.deltaY > 0 ? 1 : -1;
    };
    const menu = (e: MouseEvent) => {
      if (locked()) e.preventDefault();
    };
    const lockChange = () => {
      if (!locked()) {
        // Released (Esc or the browser): nothing stays pressed.
        keys.clear();
        updateMove();
        input.current.held = 0;
      }
    };
    const blur = () => {
      keys.clear();
      updateMove();
      input.current.held = 0;
    };
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    document.addEventListener('mousemove', move);
    document.addEventListener('mousedown', mouseDown);
    document.addEventListener('mouseup', mouseUp);
    document.addEventListener('wheel', wheel, { passive: true });
    document.addEventListener('contextmenu', menu);
    document.addEventListener('pointerlockchange', lockChange);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mousedown', mouseDown);
      document.removeEventListener('mouseup', mouseUp);
      document.removeEventListener('wheel', wheel);
      document.removeEventListener('contextmenu', menu);
      document.removeEventListener('pointerlockchange', lockChange);
      window.removeEventListener('blur', blur);
      if (locked()) document.exitPointerLock?.();
    };
  }, [input, o.enabled]);
}

/** Releases the mouse (menus need it). */
export function releasePointer(): void {
  if (Platform.OS === 'web' && typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock?.();
}
