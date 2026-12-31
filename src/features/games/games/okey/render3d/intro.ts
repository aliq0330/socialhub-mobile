/**
 * The 2D -> 3D switch animation (docs/OKEY-3D.md section 10). Pure timing, no three.js:
 * the flat table fades out over a top-down 3D picture of the same game, then the camera tilts down and moves in to the playing view
 * while my rack slides up from below and its tiles stand up one column after another.
 * `t` runs from 0 (start, straight down) to 1 (the playing view); every function here returns the playing pose at t >= 1.
 */
import { CAMERA_PITCH } from './tableScene.ts';

/** How long the flat table takes to fade out (the 3D picture holds still, seen from above). */
export const INTRO_FADE_MS = 350;
/** How long the camera move takes after the fade. */
export const INTRO_MOVE_MS = 1500;
/** The camera's pitch at the start: almost straight down, like the flat table. */
export const INTRO_START_PITCH = 88;

/** Smoothstep, clamped to 0..1. */
export function ease(x: number): number {
  if (!(x > 0)) return 0;
  if (x >= 1) return 1;
  return x * x * (3 - 2 * x);
}

/** Animation time 0..1 after `elapsedMs` since the 3D picture was first drawn (0 while the flat table fades). */
export function introTime(elapsedMs: number): number {
  return Math.max(0, Math.min(1, (elapsedMs - INTRO_FADE_MS) / INTRO_MOVE_MS));
}

/** The main camera's pitch in degrees, on the way to the pitch it plays at. */
export function introPitch(t: number, play: number = CAMERA_PITCH): number {
  return INTRO_START_PITCH + (play - INTRO_START_PITCH) * ease(t);
}

/** How far my rack still is below its place, as a fraction (1 = a rack height plus a margin lower, 0 = in place). */
export function rackSlide(t: number): number {
  return 1 - ease((t - 0.05) / 0.55);
}

/** How far a rack tile has stood up (0 = lying on its back, 1 = in its slot); columns 0..14 follow one another from the left. */
export function tileRise(t: number, column: number): number {
  return ease((t - 0.3 - Math.min(column, 14) * 0.02) / 0.4);
}
