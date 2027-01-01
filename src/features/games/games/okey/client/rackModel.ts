import type { Rack } from '../engine/assist.ts';
import { RACK_COLS, RACK_SLOTS, rackOf } from '../engine/assist.ts';
import { endKey, growMeld, isIslek } from '../engine/e101.ts';
import { meldPoints, readMeld, readPair, swapOkey } from '../engine/melds.ts';
import type { TableMeld } from '../engine/melds.ts';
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

/** The empty place nearest to a point inside the rack (from its corner), or -1 when it is full. */
export function nearestEmpty(rack: Rack, m: TileMetrics, x: number, y: number): number {
  let best = -1;
  let near = Infinity;
  for (let i = 0; i < RACK_SLOTS; i++) {
    if (rack[i] !== null && rack[i] !== undefined) continue;
    const p = slotSpot(m, i);
    const d = Math.hypot(p.x + m.tileW / 2 - x, p.y + m.tileH / 2 - y);
    if (d < near) { near = d; best = i; }
  }
  return best;
}

/** My rack for the tiles I hold now: everything stays where it was, and a tile just drawn goes to the place I dragged it to (`wish`) if that is still empty. */
export function rackWith(hand: readonly TileId[], previous: Rack | null, wish: number | null): Rack {
  const rack = rackOf(hand, previous);
  if (wish === null || !previous || rack[wish] !== null) return rack;
  const fresh = hand.filter((id) => !previous.includes(id));
  return fresh.length === 1 ? moveTile(rack, rack.indexOf(fresh[0] as TileId), wish) : rack;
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

/** Sizes of the rack: a closed body (`cap` wide at both ends, `top` above and below), in it two wells of 15 places with a lip under each. */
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
  top: number;
  lip: number;
  rackW: number;
  rackH: number;
}
export const RACK_ROWS = RACK_SLOTS / RACK_COLS;
/** Height of a tile for one of width; the tiles of a real set. */
export const TILE_SHAPE = 1.28;

/** The largest rack that fits a room of this width and height. */
export function rackMetrics(roomW: number, roomH: number): TileMetrics {
  const cap = Math.round(Math.max(7, Math.min(14, roomW / 50)));
  const lip = Math.round(Math.max(3, Math.min(7, roomH / 24)));
  const top = 5;
  const airTop = 3;
  const airLow = 3;
  const air = airTop + airLow + lip;
  const byHeight = Math.floor((roomH - top * 2 - air * RACK_ROWS) / RACK_ROWS / TILE_SHAPE);
  const inner = roomW - cap * 2 - 4;
  const gapOf = (w: number): number => Math.max(2, Math.round(w * 0.09));
  let tileW = Math.max(16, Math.min(58, byHeight, Math.floor(inner / RACK_COLS)));
  while (tileW > 16 && (tileW + gapOf(tileW)) * RACK_COLS > inner) tileW -= 1;
  // a little more air between the tiles when the height decides, never so much that groups fall apart
  const stepX = Math.floor(Math.min(inner / RACK_COLS, tileW * 1.22) * 2) / 2;
  const tileH = Math.round(tileW * TILE_SHAPE);
  const stepY = tileH + air;
  return { tileW, tileH, stepX, stepY, cap, top, lip, rackW: Math.ceil(stepX * RACK_COLS + cap * 2 + 4), rackH: stepY * RACK_ROWS + top * 2, x0: cap + 2 + (stepX - tileW) / 2, y0: top + airTop };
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

/** "Taşları İşle": every tile (not the okey, and never the last one) that fits a set or run on the table, planned on a copy so later tiles see earlier ones; never more than two at one end. */
export function planAutoAdd(view: PlayerView): Action[] {
  const out: Action[] = [];
  const hand = view.hand.slice();
  const melds = view.melds.map((m) => ({ id: m.id, meld: m.meld }));
  const ends: Record<string, number> = { ...view.ends };
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const id of hand.slice()) {
      if (hand.length <= 1) return out;
      if (isWild(id, view.okey)) continue;
      for (const m of melds) {
        const grown = growMeld(m, id, view.okey, ends);
        if (!grown) continue;
        m.meld = grown.next;
        if (grown.end) ends[endKey(m.id, grown.end)] = (ends[endKey(m.id, grown.end)] ?? 0) + 1;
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


/** Every table meld a tile can be added to, or whose okey it can take the place of, with the meld it would become. One tile can fit several places. */
export function addPlans(view: PlayerView, id: TileId): { id: number; next: TableMeld }[] {
  if (isWild(id, view.okey)) return [];
  const out: { id: number; next: TableMeld }[] = [];
  for (const m of view.melds) {
    const next = (growMeld(m, id, view.okey, view.ends) ?? swapOkey(m.meld, id, view.okey))?.next;
    if (next) out.push({ id: m.id, next });
  }
  return out;
}

/** Every place where one of my tiles can go right now, with the tile that goes there: what glows on an assisted table before anything is chosen. Not for an okey: it fits nearly everywhere. */
export function allPlans(view: PlayerView): { tile: TileId; id: number; next: TableMeld }[] {
  return view.hand.filter((tile) => !isWild(tile, view.okey)).flatMap((tile) => addPlans(view, tile).filter((p) => view.hand.length > 1 || p.next.tiles.length === view.melds.find((m) => m.id === p.id)?.meld.tiles.length).map((p) => ({ tile, ...p })));
}

/** Ids of the melds a tile can be added to. */
export function addTargets(view: PlayerView, id: TileId): number[] {
  return addPlans(view, id).map((p) => p.id);
}

/** "İşlek" tiles: the ones in my hand that fit a meld on the table right now (never the okey, never the last tile), so that throwing one costs 101, opened or not. Assisted tables only. */
export function islekTiles(view: PlayerView): Set<TileId> {
  const out = new Set<TileId>();
  if (!view.config.assisted || view.config.mode !== 'e101' || view.hand.length <= 1) return out;
  if (view.turn !== view.seat || view.status !== 'playing' || view.phase !== 'act') return out;
  for (const id of view.hand) if (isIslek(view.melds, id, view.okey, view.ends)) out.add(id);
  return out;
}

/** What throwing this tile would cost 101 for: the okey, or a tile that fits the table. The last tile is free. */
export function throwCosts(view: PlayerView, id: TileId): 'okey' | 'islek' | null {
  if (view.config.mode !== 'e101' || view.hand.length <= 1) return null;
  return isWild(id, view.okey) ? 'okey' : isIslek(view.melds, id, view.okey, view.ends) ? 'islek' : null;
}
