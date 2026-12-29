/**
 * Which seat of the 3D view a tap lands on. Seats carry no mark on the floor (owner, 2026-12-28: no circles under the chairs); near a free one the "Sit"
 * button appears. Like the name tags, seats are not touchable views: the camera surface owns every touch, so a short tap is matched here.
 */

/** Where a seat is on the screen (view pixels): the top of its cushion (x, y) and the floor under it (x2, y2). A tap on the chair, its foot or anything between counts. */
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

/** The seat closest to a tap and within `SEAT_TAP_RADIUS` of its chair-to-floor line, or null. */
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
