import type { Mode } from '../engine/types.ts';
import { GRID_COLS, GRID_ROWS, PAIR_LANES } from './meldGrid.ts';
import { rackMetrics } from './rackModel.ts';
import type { TileMetrics } from './rackModel.ts';

export interface Rect { x: number; y: number; w: number; h: number }
/** Where the menu opens under its button: to the side with room, because the button stands on the left in classic and on the right in 101. */
export type MenuAt = { top: number } & ({ left: number } | { right: number });
export const menuAt = (button: Rect, width: number): MenuAt => {
  const top = button.y + button.h + 6;
  return button.x + button.w / 2 < width / 2 ? { top, left: button.x } : { top, right: width - button.x - button.w };
};

export interface Insets { left: number; right: number; top: number; bottom: number }

/** Seats are drawn relative to the viewer: 0 = me (bottom), 1 = right (plays after me), 2 = across (top), 3 = left (plays before me). */
export type Rel = 0 | 1 | 2 | 3;
export const relOf = (seat: number, me: number): Rel => ((seat - me + 4) % 4) as Rel;

/** A player at the table: the round picture (its centre and radius) and the small plate with the name. */
export interface Person { x: number; y: number; r: number; plate: Rect | null }

/** The 101 cloth: two halves of 13 columns x 13 rows, then three narrow fields for pairs (screen points). */
export interface GridPlan { cellW: number; cellH: number; y: number; laneX: [number, number]; pairX: [number, number, number]; /** The 3D table: where a place of the flat cloth is seen. */ seen?: (r: Rect) => Rect }

export interface TableLayout {
  mode: Mode;
  width: number;
  height: number;
  /** My rack: closed below too, it never touches the edge of the screen. */
  rack: Rect;
  metrics: TileMetrics;
  /** Classic: the round pictures. In 101 the picture stands in the name bar (`names`); `x`, `y` is its middle. */
  people: Record<Rel, Person>;
  /** 101 only: a long bar for everybody, upright at the sides, lying at the top and over my rack. Not drawn while it is my turn. */
  names: Record<Rel, Rect> | null;
  /** 101 only: the rules of the table, one under the other: single or team, helper, fold, which hand. */
  chips: Rect[] | null;
  /** 101 only: true while it is my turn. The bars of the people make room for the clock, the four buttons and a larger cloth. */
  turn: boolean;
  /** The last tile thrown by the seat with this relative index; 3 is the one I may take, 0 is where I throw. */
  discard: Record<Rel, Rect>;
  /** The field I throw into: my own discard with room for the words around it. */
  drop: Rect;
  indicator: Rect;
  pile: Rect;
  /** Words under a tile: indicator, pile (classic). */
  indicatorLabel: Rect | null;
  pileLabel: Rect | null;
  menu: Rect;
  /** Which hand of the match (101), or the kind of table with it (classic). */
  hand: Rect;
  scores: Rect;
  chat: Rect;
  /** What to do next. In 101 the long bar at the top with the clock, only on my turn. */
  hint: Rect;
  /** 101: the points of my groups or of the tiles I still hold. Classic: which tile is the okey. */
  sum: Rect;
  /** The arranging buttons (tables with the helper): in 101 pairs left of the rack and series right of it, in classic both on its left. */
  sort: [Rect, Rect] | null;
  /** 101: series, pairs, take back, add, one under the other in the place of the next player's bar, only on my turn. Classic: finish, helper, right of the rack. */
  actions: Rect[];
  /** 101 only. */
  grid: GridPlan | null;
}

export interface LayoutOptions { mode?: Mode; assisted?: boolean; watching?: boolean; /** 101: it is my turn. */ turn?: boolean }

/** Cloth between the rack and the edge of the screen on a phone without a home indicator. */
/** The smallest button a finger finds without looking. */
const FINGER = 44;
const AIR = 7;
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** Half points are sharp on every phone (2 or 3 pixels a point). */
const half = (v: number): number => Math.round(v * 2) / 2;
const downHalf = (v: number): number => Math.floor(v * 2) / 2;
const box = (cx: number, cy: number, w: number, h: number): Rect => R(half(cx - w / 2), half(cy - h / 2), half(w), half(h));

/**
 * All positions of the landscape table for a screen size and safe-area insets. Pure, so it is tested for several phones.
 *
 * 101 is laid out like the table the owner knows (`layout101`), classic is a round of four pictures around the pile.
 */
export function tableLayout(width: number, height: number, insets: Insets, options: LayoutOptions = {}): TableLayout {
  const { mode = 'e101', assisted = true, watching = false } = options;
  if (mode === 'e101') return layout101(width, height, insets, options);
  const left = insets.left + 5;
  const right = width - insets.right - 5;
  const usable = right - left;
  const top = insets.top;
  const bottom = height - Math.max(insets.bottom, AIR);
  const tall = bottom - top;

  // ---- the rack and the buttons beside it ----
  const sortW = clamp(usable * 0.085, 54, 104);
  const sideL = !watching && assisted ? sortW + 6 : 0;
  const sideR = watching ? 0 : sortW + 6;
  const metrics = rackMetrics(usable - sideL - sideR, tall * 0.375);
  const rack = R(half(left + sideL + (usable - sideL - sideR - metrics.rackW) / 2), half(bottom - metrics.rackH), metrics.rackW, metrics.rackH);
  // held upright the rack is low, and two buttons beside it would be too small for a finger: they reach above it
  const upright = height > width;
  const btnH = Math.max(half((metrics.rackH - 10) / 2), upright ? FINGER : 0);
  const low = rack.y + metrics.rackH - 3 - btnH;
  const col = (x: number, w: number): [Rect, Rect] => [R(half(x), low - 4 - btnH, half(w), btnH), R(half(x), low, half(w), btnH)];
  const sort = !watching && assisted ? col(left, sortW) : null;
  const actions = watching ? [] : col(right - sortW, sortW);
  const zone = rack.y - top;
  const at = (v: number, of: number): number => top + (v * zone) / of;

  const f = 262;
  const s = clamp(Math.min(zone / f, usable / 860), 0.72, 1.55);
  const y = (v: number): number => at(v, f);
  const cx = (left + right) / 2;
  const btn = upright ? FINGER : clamp(40 * s, 34, 48);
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
    mode, width, height, rack, metrics, people, discard,
    drop: R(discard[0].x - 7, discard[0].y - 7, discard[0].w + 14, discard[0].h + 14),
    indicator, pile,
    indicatorLabel: R(half(cx + 40 * s - 42), half(indicator.y + ph + 9 * s), 84, labelH),
    pileLabel: R(half(cx - 44 * s - 42), half(pile.y + ph + 9 * s), 84, labelH),
    menu: R(left + 5, half(barY), btn, btn),
    hand: R(left + 5 + btn + 8, half(barY + btn / 2 - 13), half(Math.min(128, cx - 62 * s - left - btn - 20)), 26),
    scores: R(half(right - 5 - btn * 2 - 6), half(barY), btn, btn),
    chat: R(half(right - 5 - btn), half(barY), btn, btn),
    sum: box(cx, y(217), Math.min(150, 124 * Math.max(1, s)), clamp(24 * s, 22, 30)),
    // held upright there is nothing beside it: the words need the room
    hint: box(cx, y(247), Math.min(300, upright ? Math.min(usable * 0.72, usable - 2 * (sortW + 7)) : usable * 0.34), clamp(24 * s, 22, 30)),
    sort, actions, grid: null, names: null, chips: null, turn: false,
  };
}

/**
 * 101, the way the owner's reference pictures have it. From left to right: a tile thrown to the player before me, that player's upright bar,
 * the tile I may take | the cloth in two halves, column k = number k, one group a row, 13 rows | the rules, indicator, pile, my points |
 * three fields for pairs | a tile thrown to the next player, their bar, where I throw. The player across is at the top, I am over my rack.
 *
 * On my turn the bars go: the clock runs along the top, the four buttons stand where the next player's bar was, and the cloth grows to the left
 * and down to the rack (its right edge and the top of the pair fields stay where they are). The rack, the piles and the thrown tiles never move.
 */
function layout101(width: number, height: number, insets: Insets, options: LayoutOptions): TableLayout {
  const { assisted = true, watching = false, turn: asked = false } = options;
  const turn = asked && !watching;
  // some cloth beside everything on a phone without a notch
  const left = Math.max(insets.left + 5, 14);
  const right = width - Math.max(insets.right + 5, 14);
  const usable = right - left;
  const top = insets.top;
  const bottom = height - Math.max(insets.bottom, AIR);
  const tall = bottom - top;
  const k = clamp(usable / 740, 0.84, 1.6);

  // ---- the rack between its two buttons ----
  const keyW = half(44 * k);
  const side = watching || assisted ? keyW + 5 : 0;
  const metrics = rackMetrics(usable - side * 2, tall * 0.308);
  const rack = R(half(left + (usable - metrics.rackW) / 2), half(bottom - metrics.rackH), metrics.rackW, metrics.rackH);
  const key = (x: number): Rect => R(half(x), rack.y + 2, keyW, metrics.rackH - 6);
  const sort: [Rect, Rect] | null = !watching && assisted ? [key(left), key(right - keyW)] : null;

  // ---- the lines of the table: the row at the top, the field, my bar ----
  const barH = half(clamp(24 * Math.min(k, tall / 369), 22, 34));
  const barY = half(top + 3);
  const y0 = barY + barH + 4;
  const y1 = rack.y - 5;
  const room = y1 - y0;
  const myBarY = rack.y - 4 - barH;

  // ---- columns ----
  const midW = half(48 * k);
  const actW = half(Math.max(62, 68 * k));
  const leftW = half(44 * k);
  const gap = 5;
  const cells = GRID_COLS * 2 + PAIR_LANES * 2;
  const free = usable - leftW - midW - actW - gap * 5 - 2;
  let cellW = downHalf(free / cells);
  let cellH = downHalf(Math.min(room / GRID_ROWS, cellW * 1.4));
  // wide and low phones: numbers need no wider cell than this
  cellW = Math.min(cellW, downHalf(cellH * 1.16));
  const spare = (free - cellW * cells) / 2;
  const pairs0 = half(right - actW - gap - spare * 0.7 - cellW * PAIR_LANES * 2);
  const midX = half(pairs0 - gap - midW);
  const halves1 = midX - gap;
  if (!turn) {
    const low = downHalf(Math.min(cellH, (myBarY - 4 - y0) / GRID_ROWS));
    cellW = Math.max(downHalf(cellW * 0.8), downHalf((cellW * low) / cellH));
    cellH = low;
  }
  const x0 = halves1 - cellW * GRID_COLS * 2;
  const grid: GridPlan = { cellW, cellH, y: y0, laneX: [x0, x0 + cellW * GRID_COLS], pairX: [pairs0, pairs0 + cellW * 2, pairs0 + cellW * 4] };

  // ---- the two sides: tile, bar, tile ----
  const s = Math.min(k, room / 226);
  const tw = half(30 * s);
  const th = half(39 * s);
  const edge = 2;
  const barW = half(30 * k);
  const inL = left + half(10 * k);
  const inR = right - half(10 * k) - tw;
  const upY = y0 + edge;
  const lowY = y1 - edge - th - 2;
  const discard: Record<Rel, Rect> = { 0: R(inR, lowY, tw, th), 1: R(inR, upY, tw, th), 2: R(inL, upY, tw, th), 3: R(inL, lowY, tw, th) };
  const sideY = upY + th + edge + 7;
  const sideH = lowY - edge - 6 - sideY;
  const lyingW = half(140 * k);
  const cx = (left + right) / 2;
  const names: Record<Rel, Rect> = {
    0: R(half(cx - lyingW / 2), myBarY, lyingW, barH),
    1: R(right - barW, sideY, barW, sideH),
    2: R(half(cx - lyingW / 2), barY, lyingW, barH),
    3: R(left, sideY, barW, sideH),
  };
  const actH = Math.min(46, downHalf((sideH - 9) / 4));
  const actY = sideY + (sideH - actH * 4 - 9) / 2;
  const actions = turn ? [0, 1, 2, 3].map((i) => R(right - actW, half(actY + i * (actH + 3)), actW, actH)) : [];

  // ---- the middle column: rules, indicator, pile, my points ----
  const chipH = half(19 * s);
  const chips = [0, 1, 2, 3].map((i) => R(midX, half(y0 + i * (chipH + 3 * s)), midW, chipH));
  const sumH = half(23 * s);
  const sum = R(midX, y1 - sumH - 2, midW, sumH);
  const from = (chips[3] as Rect).y + chipH;
  const air = (sum.y - from - th * 2) / 3;
  const mx = midX + midW / 2;
  const indicator = R(half(mx - tw / 2), half(from + air), tw, th);
  const pile = R(indicator.x, half(from + air * 2 + th - 1), tw, th);

  const btnW = half(34 * k);
  const top3 = (i: number): Rect => R(half(right - btnW * (i + 1) - 4 * i), barY, btnW, barH);
  const people = Object.fromEntries(([0, 1, 2, 3] as Rel[]).map((rel) => {
    const n = names[rel];
    const r = Math.min(n.w, n.h) / 2 - 3;
    return [rel, { x: n.x + r + 3, y: n.y + r + 3, r, plate: null }];
  })) as Record<Rel, Person>;
  return {
    mode: 'e101', width, height, rack, metrics, people, names, chips, turn, discard, indicator, pile, grid, sum, sort, actions,
    drop: R(discard[0].x - 3, discard[0].y - 3, tw + 6, th + 7),
    indicatorLabel: null, pileLabel: null,
    menu: top3(0), chat: top3(1), scores: top3(2),
    hand: chips[3] as Rect,
    hint: R(left, barY, half(right - btnW * 2 - 12 - left), barH),
  };
}

/** True when a rectangle lies inside the screen (tests use it for every phone size). */
export function inside(r: Rect, w: number, h: number): boolean { return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5; }
export function overlaps(a: Rect, b: Rect): boolean { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
