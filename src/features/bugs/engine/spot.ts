/** Where the floating button stands. Pure. */
export const SIZE = 46;
const MARGIN = 8;

/** The edge it leans on, and how far down it stands (0 = as high as it may, 1 = as low): the same place on every screen size and when the phone is turned. */
export interface Spot { side: 'left' | 'right'; down: number }
export const FIRST_SPOT: Spot = { side: 'right', down: 0.5 };

export interface Room { width: number; height: number; top: number; bottom: number; left: number; right: number }

/** The bar with the five tabs stays free. */
const BAR = 84;
const range = (r: Room) => ({ from: r.top + MARGIN, to: Math.max(r.top + MARGIN, r.height - r.bottom - (r.height > r.width ? BAR : MARGIN) - SIZE) });

export function placeOf(spot: Spot, room: Room): { x: number; y: number } {
  const { from, to } = range(room);
  return { x: spot.side === 'left' ? room.left + MARGIN : room.width - room.right - MARGIN - SIZE, y: from + (to - from) * spot.down };
}
/** Under the finger it may be anywhere on the screen. */
export const heldAt = (x: number, y: number, room: Room) => ({ x: Math.max(0, Math.min(room.width - SIZE, x)), y: Math.max(room.top, Math.min(room.height - SIZE, y)) });

/** Let go: it goes to the nearer edge. */
export function spotAt(x: number, y: number, room: Room): Spot {
  const { from, to } = range(room);
  return { side: x + SIZE / 2 < room.width / 2 ? 'left' : 'right', down: to > from ? Math.max(0, Math.min(1, (y - from) / (to - from))) : 0 };
}

export function readSpot(raw: unknown): Spot {
  const { side, down } = (raw ?? {}) as Partial<Spot>;
  return (side === 'left' || side === 'right') && typeof down === 'number' && down >= 0 && down <= 1 ? { side, down } : FIRST_SPOT;
}

/** In a match and in a venue the button is see-through. */
export const isPlaying = (path: string): boolean => /^\/(games\/(room|chat)\/|games\/solo\/(?!.*leaderboard)|world\/room\/)/.test(path);
