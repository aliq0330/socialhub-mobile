import type { Rack } from '../engine/assist.ts';
import { RACK_COLS, RACK_SLOTS } from '../engine/assist.ts';
import { extendMeld, meldPoints, readMeld, readPair } from '../engine/melds.ts';
import type { Meld } from '../engine/melds.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { faceOf, isWild } from '../engine/tiles.ts';
import type { Action } from '../engine/types.ts';
import type { PlayerView } from '../engine/view.ts';

/**
 * Pure rack logic (the two-row tile holder), tested without a screen. Slots 0..14 are the upper row, 15..29 the lower row.
 */
export { RACK_COLS, RACK_SLOTS };

/** Drop a tile on a slot: an empty slot takes it, an occupied slot swaps with it. Returns a new rack. */
export function moveTile(rack: Rack, from: number, to: number): Rack {
  if (from === to || from < 0 || to < 0 || from >= RACK_SLOTS || to >= RACK_SLOTS) return rack;
  const next = rack.slice();
  const a = next[from] ?? null;
  if (a === null) return rack;
  next[from] = next[to] ?? null;
  next[to] = a;
  return next;
}

/** Slot index under a touch point inside the rack area, or -1 outside it. Tiles are laid out in `cols` x 2 equal cells. */
export function slotAt(x: number, y: number, cellW: number, cellH: number, padX = 0, padY = 0): number {
  const col = Math.floor((x - padX) / cellW);
  const row = Math.floor((y - padY) / cellH);
  if (col < 0 || col >= RACK_COLS || row < 0 || row > 1) return -1;
  return row * RACK_COLS + col;
}

export type SortKey = 'color' | 'number';

/** Sorts the tiles in place of their positions: by colour then number, or by number then colour; wildcards go to the far end. */
export function sortRack(rack: Rack, okey: Okey, by: SortKey): Rack {
  const tiles = rack.filter((x): x is TileId => x !== null);
  const key = (id: TileId): number => {
    if (isWild(id, okey)) return 9999;
    const f = faceOf(id, okey);
    if (!f) return 9998;
    return by === 'color' ? f.color * 100 + f.value : f.value * 10 + f.color;
  };
  tiles.sort((a, b) => key(a) - key(b) || a - b);
  const out: Rack = new Array(RACK_SLOTS).fill(null);
  tiles.forEach((id, i) => { out[i < RACK_COLS ? i : RACK_COLS + (i - RACK_COLS)] = id; });
  return out;
}

/** Sizes of the flat rack: two shelves of 15 places in dark wood, a brass lip under each, brass caps at both ends. */
export interface TileMetrics {
  tileW: number;
  tileH: number;
  /** From one place to the next, and from the upper shelf to the lower one. */
  stepX: number;
  stepY: number;
  /** The upper left corner of the first tile, inside the rack. */
  x0: number;
  y0: number;
  cap: number;
  lip: number;
  rackW: number;
  rackH: number;
}
export const RACK_ROWS = RACK_SLOTS / RACK_COLS;
/** Height of a tile for one of width; the tiles of a real set. */
export const TILE_SHAPE = 1.32;

/** The largest rack that fits a room of this width and height. */
export function rackMetrics(roomW: number, roomH: number): TileMetrics {
  const cap = Math.round(Math.max(7, Math.min(13, roomW / 55)));
  const lip = Math.round(Math.max(4, Math.min(8, roomH / 18)));
  const airTop = 4;
  const airLow = 2;
  const air = airTop + airLow + lip;
  const byHeight = Math.floor((roomH - air * RACK_ROWS) / RACK_ROWS / TILE_SHAPE);
  const inner = roomW - cap * 2 - 4;
  const gapOf = (w: number): number => Math.max(2, Math.round(w * 0.09));
  let tileW = Math.max(16, Math.min(58, byHeight, Math.floor(inner / RACK_COLS)));
  while (tileW > 16 && (tileW + gapOf(tileW)) * RACK_COLS > inner) tileW -= 1;
  // a little more air between the tiles when the height decides, never so much that groups fall apart
  const stepX = Math.floor(Math.min(inner / RACK_COLS, tileW * 1.22) * 2) / 2;
  const tileH = Math.round(tileW * TILE_SHAPE);
  const stepY = tileH + air;
  return { tileW, tileH, stepX, stepY, cap, lip, rackW: Math.ceil(stepX * RACK_COLS + cap * 2 + 4), rackH: stepY * RACK_ROWS, x0: cap + 2 + (stepX - tileW) / 2, y0: airTop };
}

/** Upper left corner of a place inside the rack. */
export function slotSpot(m: TileMetrics, slot: number): { x: number; y: number } {
  return { x: m.x0 + (slot % RACK_COLS) * m.stepX, y: m.y0 + Math.floor(slot / RACK_COLS) * m.stepY };
}

/** Where finished sets and runs lie on the rack: their first place and how many tiles, for the green line under them. */
export function readyGroups(rack: Rack, okey: Okey): { slot: number; len: number }[] {
  const out: { slot: number; len: number }[] = [];
  let from = 0;
  for (let i = 0; i <= RACK_SLOTS; i++) {
    const edge = i % RACK_COLS === 0;
    const empty = i === RACK_SLOTS || rack[i] === null || rack[i] === undefined;
    if (edge || empty) {
      const ids = rack.slice(from, i).filter((x): x is TileId => x !== null && x !== undefined);
      if (ids.length >= 3 && readMeld(ids, okey) !== null) out.push({ slot: from, len: ids.length });
      from = empty ? i + 1 : i;
    }
  }
  return out;
}

/**
 * The groups the player has put side by side: tiles next to each other in one row, separated by an empty slot (or the row's end).
 * "Open" sends exactly these groups, so the player decides which tiles belong together and the server checks them.
 */
export function groupsOfRack(rack: Rack): TileId[][] {
  const out: TileId[][] = [];
  for (let row = 0; row < RACK_SLOTS / RACK_COLS; row++) {
    let cur: TileId[] = [];
    for (let c = 0; c < RACK_COLS; c++) {
      const id = rack[row * RACK_COLS + c];
      if (id === null || id === undefined) { if (cur.length) out.push(cur); cur = []; } else cur.push(id);
    }
    if (cur.length) out.push(cur);
  }
  return out;
}

/** Groups on the rack that read as a set or a run (for "open"), and pairs (for "open with pairs"). The server checks them again. */
export function openableGroups(rack: Rack, okey: Okey): { groups: TileId[][]; pairs: TileId[][]; points: number } {
  const all = groupsOfRack(rack);
  const groups = all.filter((g) => g.length >= 3 && readMeld(g, okey) !== null);
  const pairs = all.filter((g) => g.length === 2 && readPair(g, okey) !== null);
  const points = groups.reduce((sum, g) => { const m = readMeld(g, okey); return sum + (m ? meldPoints(m) : 0); }, 0);
  return { groups, pairs, points };
}

/** "Taşları İşle": every tile (not the okey, and never the last one) that fits a set or run on the table, planned on a copy so later tiles see earlier ones. */
export function planAutoAdd(view: PlayerView): Action[] {
  const out: Action[] = [];
  const hand = view.hand.slice();
  const melds = view.melds.map((m) => ({ id: m.id, meld: m.meld }));
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const id of hand.slice()) {
      if (hand.length <= 1) return out;
      if (isWild(id, view.okey)) continue;
      for (const m of melds) {
        if (m.meld.kind === 'pair') continue;
        const next = extendMeld(m.meld, id, view.okey);
        if (!next) continue;
        m.meld = next;
        out.push({ t: 'add', tile: id, meld: m.id });
        hand.splice(hand.indexOf(id), 1);
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
  return out;
}


/** Every table meld (not pairs) a tile can be added to, with the meld it would become. One tile can fit several places. */
export function addPlans(view: PlayerView, id: TileId): { id: number; next: Meld }[] {
  if (isWild(id, view.okey)) return [];
  const out: { id: number; next: Meld }[] = [];
  for (const m of view.melds) {
    if (m.meld.kind === 'pair') continue;
    const next = extendMeld(m.meld, id, view.okey);
    if (next) out.push({ id: m.id, next });
  }
  return out;
}

/** Ids of the melds a tile can be added to. */
export function addTargets(view: PlayerView, id: TileId): number[] {
  return addPlans(view, id).map((p) => p.id);
}

/** "İşlek" tiles: the ones in my hand that fit a meld on the table right now (never the okey, never the last tile). Assisted tables only. */
export function islekTiles(view: PlayerView): Set<TileId> {
  const out = new Set<TileId>();
  if (!view.config.assisted || view.config.mode !== 'e101' || view.hand.length <= 1) return out;
  if (view.turn !== view.seat || view.status !== 'playing' || view.phase !== 'act') return out;
  if (view.opened[view.seat] !== true || view.openedByPairs[view.seat] === true) return out;
  for (const id of view.hand) if (addTargets(view, id).length > 0) out.add(id);
  return out;
}
