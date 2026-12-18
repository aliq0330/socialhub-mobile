import { BTN, PITCH_LIMIT } from '../engine/movement.ts';

/**
 * What the player is doing with the controls right now. Touch buttons, the joystick, camera drag, gyroscope, keyboard and mouse all
 * write here; the stage reads it once per input step (30 Hz) and turns it into a command for the server.
 */
export interface InputState {
  /** Joystick / WASD: strafe right (+x) and forward (+y), each -1..1. */
  moveX: number;
  moveY: number;
  /** Look direction the player wants (radians). Drag, mouse and gyro add to it. */
  yaw: number;
  pitch: number;
  /** Buttons held (BTN bits). */
  held: number;
  /** Buttons tapped since the last step (so a quick tap between two steps is not lost). */
  tapped: number;
  /** Aim toggled on (tap-to-aim mode). */
  aimToggle: boolean;
  /** Weapon slot asked for, -1 none. */
  slot: number;
  /** Scroll / next-weapon requests: +1 next, -1 previous. */
  cycle: number;
  /** Seconds since the last input of any kind (pause menu, idle). */
  sprintToggle: boolean;
}

export function newInput(): InputState {
  return { moveX: 0, moveY: 0, yaw: 0, pitch: 0, held: 0, tapped: 0, aimToggle: false, slot: -1, cycle: 0, sprintToggle: false };
}

export function addLook(input: InputState, dYaw: number, dPitch: number): void {
  input.yaw += dYaw;
  input.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, input.pitch + dPitch));
}

export function press(input: InputState, b: number, down: boolean): void {
  if (down) {
    input.held |= b;
    input.tapped |= b;
  } else input.held &= ~b;
}

/** Buttons for this step: held + tapped (then the taps are consumed). */
export function takeButtons(input: InputState): number {
  let b = input.held | input.tapped;
  input.tapped = 0;
  if (input.aimToggle) b |= BTN.AIM;
  if (input.sprintToggle && input.moveY > 0.5) b |= BTN.SPRINT;
  return b;
}

/** Touch look: pixels dragged → radians, scaled by the field of view so the speed feels the same when zoomed. */
export function dragToRadians(px: number, screenWidth: number, fovDeg: number, sensitivity: number): number {
  const fov = (fovDeg * Math.PI) / 180;
  return (px / Math.max(320, screenWidth)) * fov * 1.6 * sensitivity;
}

/** Joystick: dead zone and a soft curve (small tilts walk slowly, full tilt runs). */
export function stickCurve(x: number, y: number, dead = 0.12): [number, number] {
  const len = Math.hypot(x, y);
  if (len < dead) return [0, 0];
  const k = Math.min(1, (len - dead) / (1 - dead)) / len;
  return [x * k, y * k];
}
