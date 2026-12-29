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

/** How many times a tag may be moved up out of the way of a nearer one before it is left out. */
const MAX_LIFTS = 3;

/**
 * Tags people can read: the nearest person keeps their place, a tag that would cover a nearer one moves up a line (after three lines it is left out),
 * and none reaches the buttons at the top of the screen (`topEdge`). `far` is the distance to the player, own tag first. Who speaks is never left out: their
 * words hang on the tag, which then stands as high as it may.
 */
export function arrangeTags<T extends TagSpot & { far: number; say?: string | null }>(tags: readonly T[], topEdge: number): T[] {
  const kept: T[] = [];
  const order = [...tags].sort((a, b) => Number(b.self) - Number(a.self) || Number(!!b.say) - Number(!!a.say) || a.far - b.far);
  for (const tag of order) {
    let y = tag.y;
    let lifts = 0;
    const covers = () => kept.some((k) => Math.abs(k.x - tag.x) < TAG_HALF_WIDTH * 1.4 && Math.abs(k.y - y) < TAG_HEIGHT);
    while (covers() && lifts < MAX_LIFTS) {
      y -= TAG_HEIGHT;
      lifts += 1;
    }
    if (y - TAG_TOP < topEdge || covers()) {
      if (!tag.say) continue;
      y = Math.max(tag.y, topEdge + TAG_TOP);
    }
    kept.push(y === tag.y ? tag : { ...tag, y });
  }
  return kept;
}
