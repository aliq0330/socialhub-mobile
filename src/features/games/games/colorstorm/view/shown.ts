import { HAND, type StormEvent, type View } from '../engine/engine.ts';

/** What the table shows while the events of a move are still being played. Pure. */
export interface Shown { pile: { card: number; by: string | null }[]; color: number; dir: 1 | -1; counts: Record<string, number> }

export const fromView = (v: Pick<View, 'pile' | 'color' | 'dir' | 'counts'>): Shown => ({ pile: v.pile.slice(-9).map((card) => ({ card, by: null })), color: v.color, dir: v.dir, counts: { ...v.counts } });

export function land(s: Shown, e: StormEvent, gone: readonly string[] = []): Shown {
  if (e.kind === 'deal') return { pile: [{ card: e.card!, by: null }], color: e.color!, dir: 1, counts: Object.fromEntries(Object.keys(s.counts).map((p) => [p, gone.includes(p) ? 0 : HAND])) };
  if (e.kind === 'card') return { pile: [...s.pile, { card: e.card!, by: e.by }].slice(-9), color: e.color!, dir: e.dir!, counts: { ...s.counts, [e.by]: Math.max(0, s.counts[e.by]! - 1) } };
  if (e.kind === 'draw') return { ...s, counts: { ...s.counts, [e.by]: s.counts[e.by]! + e.count! } };
  return s;
}

/** Seats of the others around the table, in shares of the picture; the first sits after me (the way the game begins: to the right, over the top, to the left). */
export function seats(n: number): readonly (readonly [number, number])[] {
  const SIDE = 0.12;
  return ([
    [], [[0.5, 0.1]], [[0.78, 0.12], [0.22, 0.12]], [[1 - SIDE, 0.23], [0.5, 0.085], [SIDE, 0.23]], [[1 - SIDE, 0.25], [0.69, 0.085], [0.31, 0.085], [SIDE, 0.25]],
    [[1 - SIDE, 0.61], [1 - SIDE, 0.21], [0.5, 0.075], [SIDE, 0.21], [SIDE, 0.61]],
    [[1 - SIDE, 0.61], [1 - SIDE, 0.23], [0.68, 0.075], [0.32, 0.075], [SIDE, 0.23], [SIDE, 0.61]],
    [[1 - SIDE, 0.61], [1 - SIDE, 0.24], [0.79, 0.075], [0.5, 0.065], [0.21, 0.075], [SIDE, 0.24], [SIDE, 0.61]],
  ] as const)[n] ?? [];
}

/** My hand in one or two rows, as wide as the screen allows: middle of every card. */
export function fan(n: number, w: number, h: number, cw: number, ch: number): { x: number; y: number; rot: number }[] {
  const rows = n > 11 ? 2 : 1;
  const top = Math.ceil(n / rows);
  return Array.from({ length: n }, (_, i) => {
    const row = i < top ? 0 : 1;
    const many = row === 0 ? top : n - top;
    const k = (row === 0 ? i : i - top) - (many - 1) / 2;
    const step = many > 1 ? Math.min(cw * 0.8, (w - cw - 16) / (many - 1)) : 0;
    const tilt = Math.min(3, 26 / many);
    return { x: w / 2 + k * step, y: h - ch / 2 - 10 - (rows === 2 && row === 0 ? ch * 0.52 : 0) + k * k * Math.min(1.3, 26 / (many * many) * 2), rot: k * tilt };
  });
}
