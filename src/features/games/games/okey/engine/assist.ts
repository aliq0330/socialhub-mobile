import { readMeld } from './melds.ts';
import { bestPacking, bestPairs, candidates, findFinish } from './solver.ts';
import { faceOf, isWild } from './tiles.ts';
import type { Okey, TileId } from './tiles.ts';
import { OPEN_PAIRS, OPEN_POINTS } from './types.ts';
import type { Mode } from './types.ts';

/**
 * The helper of "yardımlı" tables. Every function takes ONLY the player's own tiles and the round's okey, and uses the same solver
 * as the rules, so it never suggests a group the game would refuse. It never draws, throws or opens for the player.
 */
export const RACK_COLS = 16;
export const RACK_SLOTS = RACK_COLS * 2;

export type Rack = (TileId | null)[];

export interface StraightCount {
  /** Sum of the points of the sets and runs found (okey counted as the tile it replaces). */
  points: number;
  groups: TileId[][];
  leftover: TileId[];
  /** 101: the opening limit reached. Classic: the hand can finish by throwing one of `finishWith`. */
  limit: number;
  reachesLimit: boolean;
  finishWith: TileId[];
}

export interface PairCount { pairs: number; groups: TileId[][]; leftover: TileId[]; limit: number; reachesLimit: boolean; finishWith: TileId[] }

/** Lays tiles into the places of the rack: each group together, one empty slot between groups, then the loose tiles. Rows are kept intact. */
export function layout(groups: readonly (readonly TileId[])[], leftover: readonly TileId[]): Rack {
  const rack: Rack = new Array(RACK_SLOTS).fill(null);
  let row = 0; let col = 0;
  const place = (id: TileId): boolean => {
    if (row > 1) return false;
    rack[row * RACK_COLS + col] = id;
    col += 1;
    return true;
  };
  const room = () => RACK_COLS - col;
  for (const g of groups) {
    if (g.length > room()) { row += 1; col = 0; }
    for (const id of g) if (!place(id)) return fallback(groups, leftover);
    col += 1; // gap between groups
  }
  // two loose tiles alone on a shelf would look like a pair: the shelves share them in another way then, if there is one
  const n = leftover.length;
  const most = Math.min(room(), n);
  let here = most;
  while (row === 0 && here >= 0 && (here === 2 || n - here === 2 || n - here > RACK_COLS)) here -= 1;
  if (here < 0) here = most;
  for (const [i, id] of leftover.entries()) {
    if (col >= RACK_COLS || (row === 0 && i === here)) { row += 1; col = 0; }
    if (!place(id)) return fallback(groups, leftover);
  }
  return rack;
}

function fallback(groups: readonly (readonly TileId[])[], leftover: readonly TileId[]): Rack {
  const flat = [...groups.flat(), ...leftover];
  const rack: Rack = new Array(RACK_SLOTS).fill(null);
  flat.forEach((id, i) => { rack[i] = id; });
  return rack;
}

export function straightGroups(hand: readonly TileId[], okey: Okey): { groups: TileId[][]; leftover: TileId[]; points: number } {
  const pack = bestPacking(hand.length, candidates(hand, okey), 'points');
  const used = new Set<number>();
  // the okey stands where it stands for (9, okey, 11), not behind the group
  const groups = pack.melds.map((c) => readMeld(c.ids, okey)?.tiles.map((t) => t.id) ?? c.ids.slice());
  for (const c of pack.melds) for (let i = 0; i < hand.length; i++) if (c.mask & (1 << i)) used.add(i);
  const leftover = hand.filter((_, i) => !used.has(i));
  return { groups, leftover, points: pack.points };
}

/** Tiles in no group the way a player keeps them: colour by colour, each from low to high, the okey last. */
export function sortLoose(tiles: readonly TileId[], okey: Okey): TileId[] {
  const key = (id: TileId): number => { const f = isWild(id, okey) ? null : faceOf(id, okey); return f ? f.color * 20 + f.value : 999; };
  return tiles.slice().sort((a, b) => key(a) - key(b) || a - b);
}

/** "Seri Diz": sets and runs together, longest first, the loose tiles after them by colour and number. */
export function arrangeStraight(hand: readonly TileId[], okey: Okey): Rack {
  const s = straightGroups(hand, okey);
  const ordered = s.groups.slice().sort((a, b) => (b.length - a.length));
  return layout(ordered, sortLoose(s.leftover, okey));
}

/** "Çift Diz": identical pairs side by side, loose tiles after. */
export function arrangePairs(hand: readonly TileId[], okey: Okey): Rack {
  const r = bestPairs(hand, okey);
  return layout(r.pairs.map((p) => [p[0], p[1]]), sortLoose(r.singles, okey));
}

/** "Otomatik Diz": the better of the two, judged by how many tiles end up in valid groups. */
export function arrangeAuto(hand: readonly TileId[], okey: Okey, mode: Mode): Rack {
  const s = straightGroups(hand, okey);
  const p = bestPairs(hand, okey);
  const straightCovered = hand.length - s.leftover.length;
  const pairCovered = p.pairs.length * 2;
  const pairWins = mode === 'classic' ? p.pairs.length >= 7 && straightCovered < hand.length - 1 : pairCovered > straightCovered + 2 && p.pairs.length >= OPEN_PAIRS - 1;
  return pairWins ? arrangePairs(hand, okey) : arrangeStraight(hand, okey);
}

/** "Düz Say". */
export function countStraight(hand: readonly TileId[], okey: Okey, mode: Mode, limit: number = OPEN_POINTS): StraightCount {
  const s = straightGroups(hand, okey);
  const finishWith = mode === 'classic' && hand.length === 15 ? findFinish(hand, okey).filter((f) => !f.byPairs).map((f) => f.discard) : [];
  return { points: s.points, groups: s.groups, leftover: s.leftover, limit, reachesLimit: mode === 'e101' && s.points >= limit, finishWith };
}

/** "Çift Say". */
export function countPairs(hand: readonly TileId[], okey: Okey, mode: Mode, limit: number = OPEN_PAIRS): PairCount {
  const r = bestPairs(hand, okey);
  const finishWith = mode === 'classic' && hand.length === 15 ? findFinish(hand, okey).filter((f) => f.byPairs).map((f) => f.discard) : [];
  return { pairs: r.pairs.length, groups: r.pairs.map((p) => [p[0], p[1]]), leftover: r.singles, limit, reachesLimit: mode === 'e101' && r.pairs.length >= limit, finishWith };
}

/** A rack that was kept: as it is, or from before 2027-01-01, when a shelf had 15 places, with the new place at the end of each shelf. Anything else is none. */
export function keptRack(slots: unknown): Rack | null {
  if (!Array.isArray(slots)) return null;
  const all = slots as Rack;
  return all.length === RACK_SLOTS ? all : all.length === 30 ? [...all.slice(0, 15), null, ...all.slice(15), null] : null;
}

/** Rack helpers (the arrangement itself is the player's own business; the server only keeps it so a reconnect restores it). */
export function rackOf(hand: readonly TileId[], previous: Rack | null): Rack {
  const rack: Rack = new Array(RACK_SLOTS).fill(null);
  const left = new Set(hand);
  if (previous) previous.forEach((id, i) => { if (id !== null && left.has(id)) { rack[i] = id; left.delete(id); } });
  if (!previous) {
    // A fresh deal fills both rows, like tiles laid out on a real rack: the first half in the upper row, the rest in the lower row.
    const upper = Math.ceil(hand.length / 2);
    hand.forEach((id, i) => { rack[i < upper ? i : RACK_COLS + (i - upper)] = id; });
    return rack;
  }
  for (const id of hand) {
    if (!left.has(id)) continue;
    const at = rack.indexOf(null);
    if (at >= 0) { rack[at] = id; left.delete(id); }
  }
  return rack;
}

/** True when `rack` holds exactly the tiles of `hand`, each once, in the places of the rack. */
export function isRackOf(rack: readonly (TileId | null)[], hand: readonly TileId[]): boolean {
  if (rack.length !== RACK_SLOTS) return false;
  const tiles = rack.filter((x): x is TileId => x !== null);
  if (tiles.length !== hand.length) return false;
  const a = [...tiles].sort((x, y) => x - y);
  const b = [...hand].sort((x, y) => x - y);
  return a.every((x, i) => x === b[i]);
}
