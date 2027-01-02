import { key, rows, type KeyDef, type KeyPlan, type Rect } from '../../kit/arena/keys.ts';

export const PAD_KEYS = ['left', 'right', 'super', 'second', 'jump', 'low', 'high'] as const;
export type PadKey = (typeof PAD_KEYS)[number];

const GAP = 8;
const NAMES: Record<PadKey, readonly [name: string, icon: string]> = {
  left: ['arcade.headball.steer', 'chevron-back'], right: ['arcade.headball.steer', 'chevron-forward'], super: ['arcade.headball.skillA', 'flame'], second: ['arcade.headball.skillB', 'sparkles'],
  jump: ['arcade.headball.jump', 'arrow-up'], low: ['arcade.headball.low', 'arrow-forward'], high: ['arcade.headball.high', 'trending-up'],
};
const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), Math.max(a, b));

/** The seven keys stand on a strip of their own under the pitch, nothing of them over the game: steering under the left thumb, the shots under the right one. */
export const headballKeys: KeyPlan = {
  unit: () => 0,
  large: 1.16,
  stick: null,
  pairs: [['left', 'right']],
  keys: (wide): KeyDef[] => {
    const piece = (id: PadKey, w: number) => key(id, NAMES[id][0], NAMES[id][1], w, 1);
    const shot = (id: PadKey) => piece(id, wide ? 1.14 : 1.1);
    const steer = [piece('left', wide ? 1.32 : 1.1), piece('right', wide ? 1.32 : 1.1)];
    // upright the two skills lie over the arrows: both thumbs stay where they are
    const arrows = (wide ? rows(GAP, steer) : rows(GAP, steer, [shot('super'), shot('second')])).map((k) => ({ ...k, left: true }));
    return [...arrows, ...(wide ? rows(GAP, [shot('high'), shot('low'), shot('jump'), shot('super'), shot('second')]) : rows(GAP, [shot('high'), shot('low')], [piece('jump', 2.2)]))];
  },
  field: (width, height, insets, wide, large) => {
    const side = Math.max(insets.left, insets.right, 14);
    const w = Math.max(1, width - side * 2);
    const big = large ? 1.16 : 1;
    // Seven keys in one row, or four beside each other in two.
    const u = Math.round(wide ? Math.min(clamp(height * 0.165, 50, 72) * big, (w - 8 * GAP) / 8.4) : Math.min(clamp(w * 0.178, 50, 74) * big, (w - 5 * GAP) / 4.5));
    const h = wide ? u : u * 2 + GAP;
    return { field: { x: side, y: height - h - padBottom(insets.bottom, wide), w, h }, u };
  },
};

/** What is left below the strip. */
export const padBottom = (inset: number, wide: boolean): number => (wide ? Math.max(inset - 8, 8) : Math.max(inset, 12));

/** A thumb that lies between the two arrows or slides over: the nearer one counts. */
export const steerAt = (x: number, y: number, at: Readonly<Record<string, Rect>>): -1 | 1 => {
  const far = ({ x: a, y: b, w, h }: Rect) => (x - a - w / 2) ** 2 + (y - b - h / 2) ** 2;
  return far(at.left!) <= far(at.right!) ? -1 : 1;
};
