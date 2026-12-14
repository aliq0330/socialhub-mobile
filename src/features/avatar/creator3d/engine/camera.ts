import type { CameraFocus } from './sliders.ts';

/**
 * Orbit camera of the creator (pure): where it looks and how far it stands, from the character's height and what is being
 * edited. Face work frames the head automatically; body work frames the whole body.
 */
export interface OrbitState {
  /** Turn around the character, radians (0 = front). */
  yaw: number;
  /** Up/down, radians, kept between -0.35 and 0.6. */
  pitch: number;
  /** 1 = framed; smaller = closer. Kept between 0.35 and 1.6. */
  zoom: number;
}

export const DEFAULT_ORBIT: Readonly<OrbitState> = { yaw: 0, pitch: 0.08, zoom: 1 };

export const VIEW_YAW = { front: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2 } as const;
export type ViewName = keyof typeof VIEW_YAW;

export function clampOrbit(o: OrbitState): OrbitState {
  return {
    yaw: ((o.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2),
    pitch: Math.min(0.6, Math.max(-0.35, o.pitch)),
    zoom: Math.min(1.6, Math.max(0.35, o.zoom)),
  };
}

/**
 * Look-at height (metres) and distance for a focus, for a character `height` metres tall and a vertical field of view.
 * `bigHead` frames the face of the stylized bodies, whose head is larger for their height (hair and chin stay in view).
 */
export function framing(focus: CameraFocus, height: number, fovDeg: number, aspect: number, bigHead = false): { targetY: number; distance: number } {
  const span = { full: height * 1.12, upper: height * 0.55, face: height * (bigHead ? 0.34 : 0.2), feet: height * 0.35 }[focus];
  const targetY = { full: height * 0.5, upper: height * 0.74, face: height * (bigHead ? 0.9 : 0.93), feet: height * 0.12 }[focus];
  const fov = (fovDeg * Math.PI) / 180;
  // fit the span vertically, and horizontally on narrow screens
  const vertical = span / 2 / Math.tan(fov / 2);
  const horizontal = (span * 0.55) / 2 / Math.tan(fov / 2) / Math.max(aspect, 0.3);
  return { targetY, distance: Math.max(vertical, horizontal) };
}

/** Camera position for an orbit around (0, targetY, 0). */
export function orbitPosition(o: OrbitState, targetY: number, distance: number): [number, number, number] {
  const d = distance * o.zoom;
  return [Math.sin(o.yaw) * Math.cos(o.pitch) * d, targetY + Math.sin(o.pitch) * d, Math.cos(o.yaw) * Math.cos(o.pitch) * d];
}

/** Smooth approach (frame-rate independent). */
export function approach(current: number, target: number, dt: number, rate = 8): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}
