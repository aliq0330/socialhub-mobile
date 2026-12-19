import { tileMetrics } from './rackModel.ts';
import type { TileMetrics } from './rackModel.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { left: number; right: number; top: number; bottom: number }

/** Seats are drawn relative to the viewer: 0 = me (bottom), 1 = right (plays after me), 2 = across (top), 3 = left (plays before me). */
export type Rel = 0 | 1 | 2 | 3;
export const relOf = (seat: number, me: number): Rel => ((seat - me + 4) % 4) as Rel;

export interface TableLayout {
  width: number;
  height: number;
  top: Rect;
  /** The navy felt, in two halves (a thin line down the middle). Melds lie here. */
  felt: Rect;
  rack: Rect;
  metrics: TileMetrics;
  plate: Record<Rel, Rect>;
  /** The four corner slots OUTSIDE the felt: the discards of the seat with this relative index lie in front of the NEXT seat. */
  discard: Record<Rel, Rect>;
  /** Column right of the felt: badges (Tek/Yardımlı/Katlamasız/El), the indicator, the draw pile. */
  info: Rect;
  badges: Rect;
  indicator: Rect;
  pile: Rect;
  /** Narrow strip for the pairs laid by players who opened with pairs. */
  pairs: Rect;
  /** Column of action buttons on my turn (101: Seri Aç, Çift Aç, Geri Topla, Taşları İşle). */
  actions: Rect;
  /** The number pill above the rack: sum of the groups arranged in the rack (before opening) or of the tiles left (after). */
  pill: Rect;
  /** The green turn clock across the top, shown on my turn instead of the opposite player's plate. */
  timer: Rect;
  seriDiz: Rect;
  ciftDiz: Rect;
  small: { w: number; h: number };
  /** Size of the indicator and pile tiles (smaller than `small` when the felt is low). */
  infoTile: { w: number; h: number };
}

const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * All positions of the landscape table for a screen size and safe-area insets. Pure, so it is tested for several phones.
 * From left to right: plate column (corner slot, plate, corner slot) | felt in two halves | info column (badges, indicator, pile)
 * | pairs strip | action column | plate column. The rack with "Çift Diz" / "Seri Diz" lies along the bottom, the own plate above it.
 */
export function tableLayout(width: number, height: number, insets: Insets): TableLayout {
  const metrics = tileMetrics(width, height, insets);
  const topH = 40;
  const left = insets.left + 4;
  const right = width - insets.right - 4;
  const usable = right - left;
  const sideW = clamp(Math.round(usable * 0.06), 40, 58);
  const infoW = clamp(Math.round(usable * 0.09), 60, 76);
  const pairsW = clamp(Math.round(usable * 0.07), 44, 62);
  const actW = clamp(Math.round(usable * 0.1), 64, 96);
  const gap = 4;
  const rackW = metrics.rackW + 28;
  const rackH = metrics.rackH + 12;
  const rack = R(Math.round((width - rackW) / 2), height - insets.bottom - rackH - 4, rackW, rackH);
  const feltTop = insets.top + topH + 2;
  const feltBottom = rack.y - 36; // own plate and the pill sit between the felt and the rack
  const feltH = Math.max(60, feltBottom - feltTop);
  const feltW = Math.max(120, usable - sideW * 2 - infoW - pairsW - actW - gap * 4);
  const felt = R(left + sideW + gap, feltTop, feltW, feltH);
  const sw = Math.max(20, Math.round(metrics.tileW * 0.9));
  const sh = Math.round(sw * 1.38);
  const small = { w: sw, h: sh };
  const leftCol = left;
  const rightCol = right - sideW;
  const slotX = (col: number) => Math.round(col + (sideW - sw) / 2);
  const discard: Record<Rel, Rect> = {
    0: R(slotX(rightCol), feltTop + feltH - sh, sw, sh), // mine: in front of the player on my right (bottom right)
    1: R(slotX(rightCol), feltTop, sw, sh), // right opponent's: in front of the player across (top right)
    2: R(slotX(leftCol), feltTop, sw, sh), // across: in front of the player on my left (top left)
    3: R(slotX(leftCol), feltTop + feltH - sh, sw, sh), // left opponent's: in front of me (bottom left, I may take it)
  };
  const cx = left + usable / 2;
  const plateY = feltTop + sh + 6;
  const plateH = Math.max(50, feltH - (sh + 6) * 2);
  const plate: Record<Rel, Rect> = {
    0: R(Math.round(rack.x + 8), rack.y - 34, 190, 30),
    1: R(rightCol, plateY, sideW, plateH),
    2: R(Math.round(cx - 95), insets.top + 2, 190, 38),
    3: R(leftCol, plateY, sideW, plateH),
  };
  const infoX = felt.x + felt.w + gap;
  const info = R(infoX, feltTop, infoW, feltH);
  const bh = clamp(Math.round(feltH * 0.1), 15, 22);
  const badges = R(infoX, feltTop, infoW, bh * 4 + 6);
  const ih = Math.max(24, Math.min(sh, Math.floor((feltH - badges.h - 22) / 2)));
  const iw = Math.round(ih / 1.38);
  const infoTile = { w: iw, h: ih };
  const indicator = R(Math.round(infoX + (infoW - iw) / 2), badges.y + badges.h + 6, iw, ih);
  const pile = R(Math.round(infoX + (infoW - iw) / 2), indicator.y + ih + 8, iw, ih);
  const pairs = R(infoX + infoW + gap, feltTop, pairsW, feltH);
  const actions = R(pairs.x + pairs.w + gap, feltTop, actW, feltH);
  const pill = R(infoX, rack.y - 30, infoW, 24);
  const timer = R(left + 44, insets.top + 10, Math.max(60, usable - 44 - 96), 18);
  const actionW = Math.max(52, Math.min(78, Math.round((width - rackW) / 2 - 14)));
  const seriDiz = R(Math.min(right - actionW, rack.x + rack.w + 6), rack.y + 4, actionW, rackH - 8);
  const ciftDiz = R(Math.max(left, rack.x - actionW - 6), rack.y + 4, actionW, rackH - 8);
  return { width, height, top: R(insets.left, insets.top, width - insets.left - insets.right, topH), felt, rack, metrics, plate, discard, info, badges, indicator, pile, pairs, actions, pill, timer, seriDiz, ciftDiz, small, infoTile };
}

/** True when a rectangle lies inside the screen (tests use it for every phone size). */
export function inside(r: Rect, w: number, h: number): boolean { return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5; }
export function overlaps(a: Rect, b: Rect): boolean { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
