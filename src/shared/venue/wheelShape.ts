/**
 * Geometry of the emote wheel: eight slices around a centre, the first one at the top, then clockwise. Pure, so it is tested in Node.
 * Coordinates are screen points; angles are measured from "up".
 */
export const WHEEL_SLICES = 8;
const STEP = 360 / WHEEL_SLICES;
/** How far the highlighted slice sticks out. */
export const WHEEL_POP = 12;
const MAX_RADIUS = 156;
const MIN_RADIUS = 96;
const INNER_RATIO = 0.4;
/** Height of the page switch above the wheel and its gap to the highlighted slice. */
const TABS_HEIGHT = 44;
const TABS_GAP = 4;

export type WheelHit = { kind: 'slice'; index: number } | { kind: 'centre' } | { kind: 'outside' };

/** What is at (dx, dy) from the wheel's centre. A highlighted slice reaches `WHEEL_POP` further out. */
export function wheelHit(dx: number, dy: number, radius: number, inner: number): WheelHit {
  const d = Math.hypot(dx, dy);
  if (d < inner) return { kind: 'centre' };
  if (d > radius + WHEEL_POP) return { kind: 'outside' };
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return { kind: 'slice', index: Math.floor(((angle + 360 + STEP / 2) % 360) / STEP) };
}

/** The point at `distance` from (cx, cy), `degrees` clockwise from up. */
export function wheelPoint(cx: number, cy: number, distance: number, degrees: number): { x: number; y: number } {
  const a = (degrees * Math.PI) / 180;
  return { x: cx + distance * Math.sin(a), y: cy - distance * Math.cos(a) };
}

/** The direction of the middle of a slice, degrees clockwise from up. */
export function sliceAngle(index: number): number {
  return index * STEP;
}

/** SVG path of one ring slice. */
export function slicePath(cx: number, cy: number, outer: number, inner: number, index: number): string {
  const from = sliceAngle(index) - STEP / 2;
  const to = from + STEP;
  const p = (r: number, deg: number) => {
    const q = wheelPoint(cx, cy, r, deg);
    return `${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
  };
  return `M ${p(inner, from)} L ${p(outer, from)} A ${outer} ${outer} 0 0 1 ${p(outer, to)} L ${p(inner, to)} A ${inner} ${inner} 0 0 0 ${p(inner, from)} Z`;
}

export interface WheelGeometry {
  centreX: number;
  centreY: number;
  radius: number;
  inner: number;
  /** Top edge of the page switch above the wheel. */
  tabsTop: number;
  /** Its left edge. */
  tabsLeft: number;
}

/**
 * Where the wheel goes: centred, around 60 % of the height, between the buttons at the top and the joystick at the bottom (so the left thumb
 * can keep walking). On small screens it shrinks. `top` and `bottom` are the heights those controls take.
 */
export function wheelGeometry(width: number, height: number, top: number, bottom: number): WheelGeometry {
  const head = TABS_HEIGHT + TABS_GAP + WHEEL_POP;
  const free = height - bottom - top - head;
  const radius = Math.round(Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, width / 2 - 16 - WHEEL_POP, free / 2)));
  const centreY = Math.round(Math.max(top + head + radius, Math.min(height * 0.6, height - bottom - radius)));
  return { centreX: Math.round(width / 2), centreY, radius, inner: Math.round(radius * INNER_RATIO), tabsTop: centreY - radius - head, tabsLeft: 0 };
}
