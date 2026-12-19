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
  felt: Rect;
  rack: Rect;
  metrics: TileMetrics;
  plate: Record<Rel, Rect>;
  /** Where the discards of the seat with this relative index lie: in front of the NEXT seat, who may take the top tile. */
  discard: Record<Rel, Rect>;
  indicator: Rect;
  pile: Rect;
  melds: Rect;
  info: Rect;
  seriDiz: Rect;
  ciftDiz: Rect;
  small: { w: number; h: number };
  backs: Record<Rel, Rect>;
}

const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

/** All positions of the landscape table for a screen size and safe-area insets. Pure, so it is tested for several phones. */
export function tableLayout(width: number, height: number, insets: Insets): TableLayout {
  const metrics = tileMetrics(width, height, insets);
  const topH = 40;
  const left = insets.left + 6;
  const right = width - insets.right - 6;
  const sideW = Math.max(58, Math.min(92, Math.round(width * 0.105)));
  const rackW = metrics.rackW + 28;
  const rackH = metrics.rackH + 12;
  const rack = R(Math.round((width - rackW) / 2), height - insets.bottom - rackH - 4, rackW, rackH);
  const feltTop = insets.top + topH + 2;
  const feltBottom = rack.y - 24; // own plate sits between the felt and the rack
  const felt = R(left + sideW, feltTop, right - left - sideW * 2, Math.max(60, feltBottom - feltTop));
  const sw = Math.max(20, Math.round(metrics.tileW * 0.9));
  const sh = Math.round(sw * 1.38);
  const small = { w: sw, h: sh };
  const pad = 8;
  const discard: Record<Rel, Rect> = {
    0: R(felt.x + felt.w - sw - pad, felt.y + felt.h - sh - pad, sw, sh), // mine: in front of the player on my right
    1: R(felt.x + felt.w - sw - pad, felt.y + pad, sw, sh), // right opponent's: in front of the player across
    2: R(felt.x + pad, felt.y + pad, sw, sh), // across: in front of the player on my left
    3: R(felt.x + pad, felt.y + felt.h - sh - pad, sw, sh), // left opponent's: in front of me (I may take it)
  };
  const cx = felt.x + felt.w / 2;
  const cy = felt.y + felt.h / 2;
  const indicator = R(Math.round(cx - sw - 6), Math.round(cy - sh / 2), sw, sh);
  const pile = R(Math.round(cx + 6), Math.round(cy - sh / 2), sw, sh);
  const plateH = Math.min(felt.h * 0.9, 150);
  const plate: Record<Rel, Rect> = {
    0: R(Math.round(rack.x + 8), rack.y - 22, 190, 22),
    1: R(right - sideW + 2, feltTop + 8, sideW - 4, plateH),
    2: R(Math.round(cx - 95), insets.top + 2, 190, 40),
    3: R(left, feltTop + 8, sideW - 4, plateH),
  };
  const backs: Record<Rel, Rect> = {
    0: R(0, 0, 0, 0),
    1: R(right - sideW + 2, feltTop + 8 + plateH + 4, sideW - 4, 40),
    2: R(Math.round(cx - 95), insets.top + 44, 190, Math.round(sh * 0.5)),
    3: R(left, feltTop + 8 + plateH + 4, sideW - 4, 40),
  };
  const actionW = Math.max(52, Math.min(78, Math.round((width - rackW) / 2 - 14)));
  const seriDiz = R(Math.min(right - actionW, rack.x + rack.w + 6), rack.y + 4, actionW, rackH - 8);
  const ciftDiz = R(Math.max(left, rack.x - actionW - 6), rack.y + 4, actionW, rackH - 8);
  const melds = R(felt.x + sw + pad * 2, felt.y + pad, Math.max(40, felt.w - (sw + pad * 2) * 2), Math.max(40, cy - sh / 2 - felt.y - pad * 2));
  const info = R(felt.x + felt.w - 96 - pad, cy - 40, 96, 80);
  return { width, height, top: R(insets.left, insets.top, width - insets.left - insets.right, topH), felt, rack, metrics, plate, discard, indicator, pile, melds, info, seriDiz, ciftDiz, small, backs };
}

/** True when a rectangle lies inside the screen (tests use it for every phone size). */
export function inside(r: Rect, w: number, h: number): boolean { return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5; }
export function overlaps(a: Rect, b: Rect): boolean { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
