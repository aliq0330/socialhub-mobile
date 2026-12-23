/** Where 3D cards lie, stand and are held. Pure data and mathematics (docs/CARD-GAMES.md). World: a card is 1 wide, the table is the plane y = 0, I sit at +z. */
export const CARD_H = 1.42;
/** Height one card adds to a pile. */
export const LAYER = 0.0125;

export interface Card3 {
  /** The same key at another place: the card travels there. */
  key: string;
  /** 0..51, 52 joker; -1 = unknown, only its back is ever seen. */
  card: number;
  /** `table`: x, z on the table, h above it. `hand`: x, y on the screen in points, `size` = width in points, h = order (a higher one lies in front). */
  place: 'table' | 'hand';
  x: number;
  y: number;
  h?: number;
  /** Turn on the table (radians, 0 = readable for me); in the hand the lean of the fan. */
  yaw?: number;
  /** Leaning up from the table, its face to whoever sits at its lower edge: 0 lies, PI/2 stands. */
  stand?: number;
  /** Turn in its own plane (the cards of a fan). */
  roll?: number;
  up: boolean;
  size: number;
  /** ms before it leaves. */
  delay?: number;
  /** Where it starts when it is new; without it, it is simply there. */
  from?: Omit<Card3, 'key' | 'card' | 'from'>;
  /** How high it flies on the way. */
  arc?: number;
  /** It may be picked up (hand) or touched (table). */
  live?: boolean;
  dim?: boolean;
  glow?: string;
  /** Throws no shadow (most cards of a fan: one shadow is enough for all). */
  bare?: boolean;
  /** Plays the sound of a card that lands. */
  land?: boolean;
}

/** How far the others' cards lean over: their backs look up and to the middle. */
const LEAN = 2.25;
/** A fan of backs held up by somebody at the table. `at` = the middle of the fan, `face` = the yaw towards the middle. */
export function rack(o: { id: string; count: number; at: readonly [number, number]; yaw: number; size?: number; most?: number; keys?: (i: number) => string }): Card3[] {
  const n = Math.min(o.count, o.most ?? 14);
  const size = o.size ?? 1;
  const step = Math.min(0.3, 2.5 / Math.max(1, n - 1)) * size;
  const [c, d] = [Math.cos(o.yaw), Math.sin(o.yaw)];
  return Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2;
    // The ends hang down in the plane of the cards; seen from the middle the later card lies in front.
    const [down, front] = [-k * k * Math.min(0.011, 0.5 / (n * n)) * size, i * 0.015 * size];
    const along = k * step;
    const near = -Math.cos(LEAN) * down - Math.sin(LEAN) * front;
    return {
      key: o.keys?.(i) ?? `${o.id}#${i}`, card: -1, place: 'table' as const, x: o.at[0] + c * along + d * near, y: o.at[1] - d * along + c * near,
      h: 0.13 * size + Math.sin(LEAN) * down - Math.cos(LEAN) * front, yaw: o.yaw, stand: LEAN, roll: -k * Math.min(0.075, 0.7 / n), up: true, size, bare: i % 4 !== 1,
    };
  });
}

export interface HandSpot { x: number; y: number; w: number; lean: number }
/** My cards at the lower edge of the screen, in one curved row or two straight ones. `top`/`high` = the strip they have. */
export function handSpots(n: number, width: number, top: number, high: number, o: { rows?: number; most?: number } = {}): HandSpot[] {
  const rows = Math.min(o.rows ?? 1, Math.max(1, n));
  const per = Math.ceil(n / rows);
  const w = Math.min(o.most ?? 78, (high / (rows > 1 ? 1.42 + (rows - 1) * 0.86 : 1.8)), rows > 1 ? (width - 14) / (1 + Math.max(4, per - 1) * 0.62) : 999);
  const h = w * CARD_H;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / per);
    const count = row < rows - 1 ? per : n - per * (rows - 1);
    const k = (i - row * per) - (count - 1) / 2;
    const step = Math.min(w * (rows > 1 ? 0.94 : 0.78), (Math.min(width, 620) - 16 - w) / Math.max(1, count - 1));
    const bow = Math.min(1.1, 24 / (count * count / 4 + 1));
    const curve = rows > 1 ? 0 : (k * k - (count - 1) ** 2 / 4) * bow;
    return { x: width / 2 + k * step, y: top + high - h / 2 - (rows - 1 - row) * w * 0.86 - (rows > 1 ? 2 : 7) + curve, w, lean: rows > 1 ? 0 : -k * Math.min(0.03, 0.3 / count) };
  });
}
export const handHigh = (rows: number, wide: boolean): number => (rows > 1 ? (wide ? 150 : 168) : wide ? 128 : 142);

/** A number from 0 to 1 that always belongs to the same card: untidy piles that do not jump about. */
export function chance(key: string, salt = 1): number {
  let h = salt * 2166136261;
  for (let i = 0; i < key.length; i += 1) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
