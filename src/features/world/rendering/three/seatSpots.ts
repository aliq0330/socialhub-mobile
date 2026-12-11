import type { SeatStatus } from '../../engine/seating.ts';

/**
 * Pure helpers for the seats you can see in the 3D view: how a seat's floor ring looks (its colour says free / taken / reserved, it fades with distance)
 * and which seat a tap lands on. Like the name tags, seats are not touchable views: the camera surface owns every touch, so a short tap is matched here.
 */

export interface RingStyle {
  color: string;
  /** 0 = not drawn. */
  alpha: number;
}

/** Colours of the floor rings. */
export const RING_COLORS: Readonly<Record<SeatStatus, string>> = { free: '#5DDC8B', taken: '#FF7A7A', reserved: '#F2C14E', yours: '#FFFFFF' };
/** Rings are fully drawn up to this distance (metres) and gone at `RING_FAR`. */
export const RING_NEAR = 8;
export const RING_FAR = 12;

/** Colour and strength of a seat's ring for its status and its distance from you. Your own seat has none; taken seats are dimmer than free ones. */
export function ringStyle(status: SeatStatus, distance: number): RingStyle {
  const color = RING_COLORS[status];
  if (status === 'yours' || !Number.isFinite(distance)) return { color, alpha: 0 };
  const fade = distance <= RING_NEAR ? 1 : distance >= RING_FAR ? 0 : (RING_FAR - distance) / (RING_FAR - RING_NEAR);
  const base = status === 'taken' ? 0.5 : 0.9;
  // quantised, so the ring colours are only re-uploaded when something visibly changed
  return { color, alpha: Math.round(base * fade * 10) / 10 };
}

/** Where a seat is on the screen (view pixels): the top of its cushion (x, y) and the middle of its floor ring (x2, y2). A tap on the chair, the ring or anything between counts. */
export interface SeatSpot {
  id: string;
  x: number;
  y: number;
  x2: number;
  y2: number;
}

/** How near (pixels) a tap has to be to a seat to count. */
export const SEAT_TAP_RADIUS = 34;

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** The seat closest to a tap and within `SEAT_TAP_RADIUS` of its chair-to-ring line, or null. */
export function seatAt(spots: readonly SeatSpot[], x: number, y: number, radius = SEAT_TAP_RADIUS): string | null {
  let best: string | null = null;
  let bestDist = radius;
  for (const s of spots) {
    const d = distanceToSegment(x, y, s.x, s.y, s.x2, s.y2);
    if (d <= bestDist) {
      bestDist = d;
      best = s.id;
    }
  }
  return best;
}
