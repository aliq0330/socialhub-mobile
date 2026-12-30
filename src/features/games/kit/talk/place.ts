interface Edges { top: number; bottom: number; left: number; right: number }
export interface FeedPlace { left?: number; right?: number; top?: number; bottom?: number; width?: number }

/** Where the last lines of the chat stand on the picture, from the safe edges. */
export interface FeedPlaces { wide?: FeedPlace; tall?: FeedPlace }

/** Two lines of the chat on the picture. */
export const FEED_HEIGHT = 34;
/** The touch stick of the arena games begins this far down on a phone on its side; no line of the chat goes lower. */
const STICK_FROM = 0.57;

/** The microphone hangs on the left edge of a phone on its side. */
const MIC = 44;

/**
 * Where the lines stand: on a phone on its side at the left edge, over the stick; upright under the top row. A game with something of its own there says another
 * place, but nothing brings the lines onto the lower part, where the thumbs are.
 */
export function feedAt(w: number, h: number, insets: Edges, own?: FeedPlaces, corner?: { left: number; top: number } | null): { left?: number; right?: number; top: number; width: number } {
  const wide = w > h;
  const p = (wide ? own?.wide : own?.tall);
  if (!p && corner) return { left: Math.max(insets.left, corner.left) + 12, top: Math.min(corner.top + 6, Math.round(h * STICK_FROM) - FEED_HEIGHT), width: Math.min(300, w - corner.left - 24) };
  return stand(p ?? {}, w, h, insets, wide);
}

function stand(p: FeedPlace, w: number, h: number, insets: Edges, wide: boolean) {
  const width = Math.min(p.width ?? (wide ? Math.round(w * 0.3) : 300), w - 28);
  const floor = Math.round(h * STICK_FROM) - FEED_HEIGHT - 4;
  const top = p.bottom !== undefined ? h - insets.bottom - p.bottom - FEED_HEIGHT : insets.top + (p.top ?? (wide ? 172 : 66));
  const side = p.right !== undefined ? { right: Math.max(insets.right, 14) + p.right } : { left: Math.max(insets.left, 14) + (p.left ?? (wide ? MIC : 0)) };
  return { ...side, top: Math.min(top, floor), width };
}
