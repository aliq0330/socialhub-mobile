/** Where a name tag is drawn (its anchor point, in view pixels) and whose it is. */
export interface TagSpot {
  id: string;
  x: number;
  y: number;
  self: boolean;
}

/** The tag box drawn around an anchor point: 120 px wide, about 24 px tall, sitting 22 px above the anchor. */
export const TAG_HALF_WIDTH = 60;
export const TAG_TOP = 22;
export const TAG_HEIGHT = 24;
/** A finger is wider than a pixel: the box is made a little bigger for touching. */
export const TAG_SLOP = 8;

/**
 * The player whose name tag is under a tap, or null. The tags are not touchable views themselves (the camera surface needs every touch to turn
 * the view with no dead zone), so a short tap is matched to the tags here. Your own tag is never a target. When tags overlap, the one whose
 * centre is closest to the finger wins.
 */
export function tagAt(tags: readonly TagSpot[], x: number, y: number): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  for (const tag of tags) {
    if (tag.self) continue;
    const left = tag.x - TAG_HALF_WIDTH - TAG_SLOP;
    const right = tag.x + TAG_HALF_WIDTH + TAG_SLOP;
    const top = tag.y - TAG_TOP - TAG_SLOP;
    const bottom = tag.y - TAG_TOP + TAG_HEIGHT + TAG_SLOP;
    if (x < left || x > right || y < top || y > bottom) continue;
    const dist = Math.hypot(x - tag.x, y - (tag.y - TAG_TOP + TAG_HEIGHT / 2));
    if (dist < bestDist) {
      bestDist = dist;
      best = tag.id;
    }
  }
  return best;
}
