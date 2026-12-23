/** Pure rules of the attachment panel: which photos are chosen, how high the panel is, what a clip's length reads. */

/** One go sends at most this many photos (the server allows 10 messages in 10 seconds: `chat_limits.message_burst`). */
export const MAX_PICKS = 10;

/** Chooses or lets go of a photo. The order of the list is the order they are sent in. A full list stays as it is. */
export function togglePick(picks: readonly string[], id: string, max = MAX_PICKS): readonly string[] {
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  return picks.length >= max ? picks : [...picks, id];
}

export interface PanelSizes {
  /** In the place of the keyboard. */
  half: number;
  /** Dragged up: more photos at once, with some of the conversation still in sight. */
  full: number;
}

export function panelSizes(windowHeight: number): PanelSizes {
  const half = Math.round(Math.min(400, Math.max(300, windowHeight * 0.44)));
  return { half, full: Math.max(half, Math.round(windowHeight * 0.68)) };
}

/** A flick decides by its direction, a slow drag by the nearest place. 0 = closed. */
export function settlePanel(height: number, velocityY: number, { half, full }: PanelSizes): number {
  const FLICK = 600;
  if (velocityY > FLICK) return height > half ? half : 0;
  if (velocityY < -FLICK) return full;
  if (height < half * 0.6) return 0;
  return height > (half + full) / 2 ? full : half;
}

/** 0:07, 12:30, 1:02:03. */
export function clipLength(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** The longest side a photo from the grid is sent with. */
export const MAX_PHOTO_SIDE = 2560;

/** The side to shrink, or null when the photo is small enough. */
export function shrinkTo(width: number, height: number, max = MAX_PHOTO_SIDE): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}
