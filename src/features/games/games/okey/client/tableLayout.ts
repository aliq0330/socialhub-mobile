import type { Mode } from '../engine/types.ts';
import { GRID_COLS, GRID_ROWS, PAIR_LANES } from './meldGrid.ts';
import { rackMetrics } from './rackModel.ts';
import type { TileMetrics } from './rackModel.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { left: number; right: number; top: number; bottom: number }

/** Seats are drawn relative to the viewer: 0 = me (bottom), 1 = right (plays after me), 2 = across (top), 3 = left (plays before me). */
export type Rel = 0 | 1 | 2 | 3;
export const relOf = (seat: number, me: number): Rel => ((seat - me + 4) % 4) as Rel;

/** A player at the table: the round picture (its centre and radius) and the small plate with the name. */
export interface Person { x: number; y: number; r: number; plate: Rect | null }

/** The 101 cloth: two halves of 13 columns x 13 rows, then three narrow fields for pairs (screen points). */
export interface GridPlan { cellW: number; cellH: number; y: number; laneX: [number, number]; pairX: [number, number, number] }

export interface TableLayout {
  mode: Mode;
  width: number;
  height: number;
  /** The cloth inside its wooden frame: it runs on under the rack. */
  cloth: Rect;
  /** My rack with its caps; the wood goes on below it to the edge of the screen. */
  rack: Rect;
  metrics: TileMetrics;
  people: Record<Rel, Person>;
  /** The last tile thrown by the seat with this relative index; 3 is the one I may take, 0 is where I throw. */
  discard: Record<Rel, Rect>;
  /** The field I throw into: my own discard with room for the words around it. */
  drop: Rect;
  indicator: Rect;
  pile: Rect;
  /** Words under a tile: whose tile I may take (101), indicator, pile. */
  takeLabel: Rect | null;
  indicatorLabel: Rect;
  pileLabel: Rect;
  menu: Rect;
  /** Which hand of the match (101), or the kind of table with it (classic). */
  hand: Rect;
  scores: Rect;
  chat: Rect;
  /** What to do next. Always there, so nothing moves when the turn changes. */
  hint: Rect;
  /** 101: the points of my groups or of the tiles I still hold. Classic: which tile is the okey. */
  sum: Rect;
  /** The arranging buttons left of the rack (tables with the helper). */
  sort: [Rect, Rect] | null;
  /** The buttons right of the rack: 101 two by two (series, pairs, take back, add), classic one under the other (finish, helper). */
  actions: Rect[];
  /** 101 only. */
  grid: GridPlan | null;
}

export interface LayoutOptions { mode?: Mode; assisted?: boolean; watching?: boolean }

const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** Half points are sharp on every phone (2 or 3 pixels a point). */
const half = (v: number): number => Math.round(v * 2) / 2;
const downHalf = (v: number): number => Math.floor(v * 2) / 2;
const box = (cx: number, cy: number, w: number, h: number): Rect => R(half(cx - w / 2), half(cy - h / 2), half(w), half(h));

/**
 * All positions of the landscape table for a screen size and safe-area insets. Pure, so it is tested for several phones, and shared by
 * the flat and the 3D table: the 3D scene of a 101 table puts its tiles exactly under these rectangles.
 *
 * 101, from left to right: the player before me with the tile I may take, and me | the cloth in two halves, column k = number k, one
 * group a row, 13 rows | the player across, indicator, pile, my points | the pairs, three fields of 13 rows | the next player, what to
 * do, where I throw. Below: arranging buttons, my rack, the four 101 buttons. The cloth reaches the top of the screen.
 */
export function tableLayout(width: number, height: number, insets: Insets, options: LayoutOptions = {}): TableLayout {
  const { mode = 'e101', assisted = true, watching = false } = options;
  const is101 = mode === 'e101';
  const left = insets.left + 5;
  const right = width - insets.right - 5;
  const usable = right - left;
  const top = insets.top;
  const bottom = height - insets.bottom;
  const tall = bottom - top;

  // ---- the rack and the buttons beside it ----
  const sortW = is101 ? clamp(usable * 0.073, 48, 92) : clamp(usable * 0.085, 54, 104);
  const actW = is101 ? clamp(usable * 0.0715, 47, 92) : sortW;
  const sideL = !watching && assisted ? sortW + 6 : 0;
  const sideR = watching ? 0 : (is101 ? actW * 2 + 4 : actW) + 6;
  const metrics = rackMetrics(usable - sideL - sideR, tall * (is101 ? 0.3 : 0.365));
  const rack = R(half(left + sideL + (usable - sideL - sideR - metrics.rackW) / 2), half(bottom - metrics.rackH), metrics.rackW, metrics.rackH);
  const btnH = half((metrics.rackH - 10) / 2);
  const col = (x: number, w: number): [Rect, Rect] => [R(half(x), rack.y + 3, half(w), btnH), R(half(x), rack.y + 7 + btnH, half(w), btnH)];
  const sort = !watching && assisted ? col(left, sortW) : null;
  const actions = watching ? [] : is101
    ? ((a, b) => [a[0], b[0], a[1], b[1]])(col(right - actW * 2 - 4, actW), col(right - actW, actW))
    : col(right - actW, actW);
  const zone = rack.y - top;
  const at = (v: number, of: number): number => top + (v * zone) / of;

  if (!is101) {
    const f = 262;
    const s = clamp(Math.min(zone / f, usable / 860), 0.72, 1.55);
    const y = (v: number): number => at(v, f);
    const cx = (left + right) / 2;
    const cloth = R(14, Math.max(8, top + 6), width - 28, height);
    const btn = clamp(40 * s, 34, 48);
    const tw = 41 * s;
    const th = 57 * s;
    const sideX = 118 * Math.max(s, usable / 905);
    const plateW = 78 * s;
    const plateH = 36 * s;
    const face = 25 * s;
    const discard: Record<Rel, Rect> = {
      0: box(right - sideX, y(218), tw, th),
      1: box(right - sideX, y(90), tw, th),
      2: box(left + sideX, y(90), tw, th),
      3: box(left + sideX, y(218), tw, th),
    };
    const faceX = 38 * s;
    const people: Record<Rel, Person> = {
      0: { x: half(left + faceX), y: half(y(229)), r: half(22 * s), plate: null },
      1: { x: half(right - faceX), y: half(y(112)), r: half(face), plate: box(right - faceX, y(112) + face + 4 * s + plateH / 2, plateW, plateH) },
      2: { x: half(cx - 34 * s), y: half(Math.max(y(30), top + 23 * s + 5)), r: half(23 * s), plate: box(cx + 32 * s, Math.max(y(30), top + 23 * s + 5), plateW, plateH) },
      3: { x: half(left + faceX), y: half(y(112)), r: half(face), plate: box(left + faceX, y(112) + face + 4 * s + plateH / 2, plateW, plateH) },
    };
    const pw = 48 * s;
    const ph = 66 * s;
    const pile = box(cx - 44 * s, y(137), pw, ph);
    const indicator = box(cx + 40 * s, y(137), pw, ph);
    const labelH = 14;
    const barY = Math.max(top + 6, y(10));
    return {
      mode, width, height, cloth, rack, metrics, people, discard,
      drop: R(discard[0].x - 7, discard[0].y - 7, discard[0].w + 14, discard[0].h + 14),
      indicator, pile,
      takeLabel: null,
      indicatorLabel: R(half(cx + 40 * s - 42), half(indicator.y + ph + 9 * s), 84, labelH),
      pileLabel: R(half(cx - 44 * s - 42), half(pile.y + ph + 9 * s), 84, labelH),
      menu: R(left + 5, half(barY), btn, btn),
      hand: R(left + 5 + btn + 8, half(barY + btn / 2 - 13), half(Math.min(128, cx - 62 * s - left - btn - 20)), 26),
      scores: R(half(right - 5 - btn * 2 - 6), half(barY), btn, btn),
      chat: R(half(right - 5 - btn), half(barY), btn, btn),
      sum: box(cx, y(217), Math.min(150, 124 * Math.max(1, s)), clamp(24 * s, 22, 30)),
      hint: box(cx, y(247), Math.min(300, usable * 0.34), clamp(24 * s, 22, 30)),
      sort, actions, grid: null,
    };
  }

  // ---- 101 ----
  const f = 289;
  const y = (v: number): number => at(v, f);
  const leftW = clamp(usable * 0.088, 60, 104);
  const midW = clamp(usable * 0.068, 52, 88);
  const rightW = clamp(usable * 0.08, 64, 100);
  const padY = 8;
  const cellH = downHalf((zone - padY - 6) / GRID_ROWS);
  const between = 5 + 7 + 7 + 7 + 8 + 4;
  const cellW = Math.min(downHalf(cellH * 1.12), downHalf((usable - leftW - midW - rightW - between) / (GRID_COLS * 2 + PAIR_LANES * 2)));
  // on a tablet the cells are as large as the rows allow; what is left over becomes air between the columns
  const spare = Math.max(0, usable - leftW - midW - rightW - between - cellW * (GRID_COLS * 2 + PAIR_LANES * 2)) / 4;
  const gridY = half(top + padY);
  const x0 = half(left + leftW + 5 + spare);
  const x1 = half(x0 + cellW * GRID_COLS + 7);
  const midX = x1 + cellW * GRID_COLS + 7 + spare;
  const p0 = half(midX + midW + 7 + spare);
  const grid: GridPlan = { cellW, cellH, y: gridY, laneX: [x0, x1], pairX: [p0, half(p0 + cellW * 2 + 4), half(p0 + (cellW * 2 + 4) * 2)] };
  const rightX = right - rightW;
  const s = clamp(zone / f, 0.8, 1.5);
  const sl = Math.min(s, leftW / 78);
  const sm = Math.min(s, midW / 61);
  const sr = Math.min(s, rightW / 72);
  const btn = Math.min(40, downHalf((rightW - 3) / 2));
  const lx = left + leftW / 2;
  const mx = midX + midW / 2;
  const rx = rightX + rightW / 2;
  const plate = (cx: number, w: number, k: number): Rect => box(cx, y(105), Math.min(w, 68 * k), 30 * Math.max(0.94, k));
  const people: Record<Rel, Person> = {
    0: { x: half(lx), y: half(y(240)), r: half(19 * sl), plate: null },
    1: { x: half(right - 19 * sr - 1), y: half(y(68)), r: half(17.5 * sr), plate: plate(rx, rightW, sr) },
    2: { x: half(mx - 13 * sm), y: half(y(25)), r: half(15 * sm), plate: box(mx, y(61), Math.min(midW, 68 * sm), 30 * Math.max(0.94, sm)) },
    3: { x: half(lx), y: half(y(68)), r: half(19 * sl), plate: plate(lx, leftW, sl) },
  };
  const drop = box(rx, y(217), 60 * sr, 78 * s);
  const throwH = Math.min(54 * sr, drop.h - 14);
  const discard: Record<Rel, Rect> = {
    0: box(rx, drop.y + drop.h / 2, throwH / 1.32, throwH),
    1: box(rightX + 15 * sr, y(68), 28 * sr, 37 * sr),
    2: box(mx + 19 * sm, y(25), 23 * sm, 31 * sm),
    3: box(lx, y(154), 40 * sl, 52 * sl),
  };
  const indicator = box(mx, y(114.5), 38 * sm, 49 * sm);
  const pile = box(mx, y(190.5), 38 * sm, 49 * sm);
  const under = (r: Rect, w: number, cx: number): Rect => R(half(cx - w / 2), half(r.y + r.h + 4), half(w), 13);
  return {
    mode, width, height, rack, metrics, people, discard, drop, indicator, pile, grid,
    cloth: R(8, 4, width - 16, height),
    takeLabel: under(discard[3], leftW + 4, lx),
    indicatorLabel: under(indicator, midW + 6, mx),
    pileLabel: under(pile, midW + 6, mx),
    menu: R(half(left), half(top + 6), btn, btn),
    hand: R(half(left + btn + 3), half(top + 6 + btn / 2 - 12), half(leftW - btn - 3), 24),
    scores: R(half(rightX), half(top + 6), btn, btn),
    chat: R(half(right - btn), half(top + 6), btn, btn),
    hint: box(rx, y(144), rightW, Math.min(44, 42 * s)),
    sum: box(mx, y(258), midW, Math.min(38, 34 * s)),
    sort, actions,
  };
}

/** True when a rectangle lies inside the screen (tests use it for every phone size). */
export function inside(r: Rect, w: number, h: number): boolean { return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5; }
export function overlaps(a: Rect, b: Rect): boolean { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
