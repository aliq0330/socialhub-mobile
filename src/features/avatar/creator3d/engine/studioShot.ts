/**
 * The camera and the layout of the creator screen (pure). The screen was designed on a 390 × 844 phone (design canvas of 2026-12-22,
 * docs/AVATAR-CREATOR.md): every vertical position below is a pixel of that design, and `layoutFor` carries it to other phones.
 */

/** What the creator frames: head to hips, the face, the head with its hair, the whole body above the panel, the whole body on the full screen. */
export type StudioFrame = 'half' | 'face' | 'hair' | 'full' | 'saved';

export const STUDIO_FOV = 24;
export const DESIGN_HEIGHT = 844;
const HEADER_TOP = 54;
/** The dial: everything from here down keeps its distance to the bottom of the screen. */
const DIAL_TOP = 466;
const BOTTOM_PART = DESIGN_HEIGHT - DIAL_TOP;

export interface StudioLayout {
  height: number;
  headerTop: number;
  /** How far the bottom part (dial, panel, dock) sits above the design's distance to the bottom edge. */
  lift: number;
}

export function layoutFor(height: number, insets: { top: number; bottom: number }): StudioLayout {
  return {
    height,
    headerTop: Math.max(12, insets.top + 7),
    // the design's dock sits 26 px above the edge of a phone with a 34 px home bar
    lift: Math.max(-12, insets.bottom - 34),
  };
}

/** A vertical position of the design on this phone: the bottom part keeps its distance to the bottom, the rest stretches. */
export function mapY(y: number, l: StudioLayout): number {
  const dial = l.height - BOTTOM_PART - l.lift;
  if (y >= DIAL_TOP) return dial + (y - DIAL_TOP);
  if (y <= HEADER_TOP) return l.headerTop + (y - HEADER_TOP);
  return l.headerTop + ((y - HEADER_TOP) * (dial - l.headerTop)) / (DIAL_TOP - HEADER_TOP);
}

/** One shot: these two heights (metres) are drawn at these two screen positions (px from the top). */
export type Shot = readonly [topMetres: number, bottomMetres: number, topPx: number, bottomPx: number];

export function studioShot(frame: StudioFrame, height: number, eye: number, l: StudioLayout): Shot {
  const y = (v: number) => mapY(v, l);
  if (frame === 'face') return [eye + 0.18, eye - 0.19, y(104), y(474)];
  if (frame === 'hair') return [eye + 0.21, eye - 0.31, y(112), y(474)];
  if (frame === 'full') return [height * 1.05, -0.02, y(112), y(446)];
  if (frame === 'saved') return [height, -0.03, y(190), y(630)];
  return [height, height * 0.5, y(158), y(520)];
}

export interface StudioCamera {
  position: [number, number, number];
  /** The camera looks at (0, targetY, 0). */
  targetY: number;
}

/** Where the camera stands so that the shot falls on its place in a view `viewHeight` px high. */
export function studioCamera(shot: Shot, viewHeight: number, turn: { yaw: number; pitch: number; zoom: number }): StudioCamera {
  const metresPerPx = (shot[0] - shot[1]) / Math.max(1, shot[3] - shot[2]);
  const span = viewHeight * metresPerPx;
  const centre = shot[0] + shot[2] * metresPerPx - span / 2;
  const focus = (shot[0] + shot[1]) / 2;
  const d = (span / 2 / Math.tan((STUDIO_FOV * Math.PI) / 360)) * turn.zoom;
  const targetY = focus + (centre - focus) * turn.zoom;
  return {
    position: [Math.sin(turn.yaw) * Math.cos(turn.pitch) * d, Math.max(0.03, targetY + Math.sin(turn.pitch) * d), Math.cos(turn.yaw) * Math.cos(turn.pitch) * d],
    targetY,
  };
}

export const REST_PITCH = 0.05;
export const clampPitch = (v: number) => Math.min(0.35, Math.max(-0.12, v));
export const clampZoom = (v: number) => Math.min(1.35, Math.max(0.55, v));

/** Degrees in 0..360. */
export const wrapDegrees = (d: number) => ((d % 360) + 360) % 360;

/** The turn (degrees) that reaches `target` from `from` the short way round. */
export function shortestTurn(from: number, target: number): number {
  return wrapDegrees(target - from + 180) - 180;
}

/** The side of the character each part of the creator shows (degrees). */
export const PART_TURN = { body: -14, face: 0, hair: -28, clothes: -14, wings: 160, animation: 8, saved: 0 } as const;

// ---- the big name behind the character

const NARROW = 'Iİ1.\'’';
const WIDE = 'MW';

/** Font size and top of the name so that it fills the width of the screen without leaving it. */
export function lettering(word: string, width: number, saved: boolean, l: StudioLayout): { size: number; top: number } {
  const ems = [...word].reduce((n, c) => n + (NARROW.includes(c) ? 0.27 : WIDE.includes(c) ? 0.66 : c === ' ' ? 0.2 : 0.49), 0);
  const size = Math.min(210, (width - 28) / Math.max(0.9, ems));
  return { size, top: mapY((saved ? 86 : 110) + Math.max(0, (165 - size) * 0.35), l) };
}

/** Capitals in the app's language (Turkish: i → İ, ı → I), without relying on the phone's own language data. */
export function upperCase(text: string, language: string): string {
  return (language === 'tr' ? text.replace(/i/g, 'İ') : text).toUpperCase();
}
