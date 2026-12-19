import type { Meld, PairMeld } from './melds.ts';
import { extendMeld, meldPoints, readMeld, readPair } from './melds.ts';
import { isWild, leftoverPoints } from './tiles.ts';
import type { TileId } from './tiles.ts';
import type { ErrorCode, GameConfig, HandState, OnTable, Seat } from './types.ts';
import { OPEN_PAIRS, OPEN_POINTS, UNOPENED_PENALTY, partnerOf } from './types.ts';

/**
 * Rule engine of 101 OKEY. Same tiles and indicator as classic, but a player must first OPEN: lay down sets/runs worth at least the
 * limit (101 points; in "katlamalı" tables each opening raises the limit for the next opener) or at least 5 pairs (çift açma).
 * After opening a player may add tiles to melds on the table (işleme). A tile taken from the ground by a player who has not opened
 * must be used to open in that same turn. A hand ends when a player throws their last tile.
 */
export function newLimits(): { points: number; pairs: number } { return { points: OPEN_POINTS, pairs: OPEN_PAIRS }; }

function uniqueInHand(hs: HandState, seat: Seat, ids: readonly TileId[]): ErrorCode | null {
  const hand = hs.hands[seat] as TileId[];
  const seen = new Set<TileId>();
  for (const id of ids) {
    if (seen.has(id)) return 'duplicate_tile';
    seen.add(id);
    if (!hand.includes(id)) return 'tile_not_in_hand';
  }
  return null;
}

export interface OpenPlan { melds: (Meld | PairMeld)[]; total: number; pairs: boolean; first: boolean }

/** Validates opening with sets/runs. Returns the plan to apply, or the reason it is refused. Does not change anything. */
export function planOpen(hs: HandState, config: GameConfig, seat: Seat, groups: readonly (readonly TileId[])[]): ErrorCode | OpenPlan {
  if (hs.openedByPairs[seat]) return 'already_opened_by_pairs';
  if (groups.length === 0) return 'bad_action';
  const all = groups.flat();
  const bad = uniqueInHand(hs, seat, all);
  if (bad) return bad;
  const melds: Meld[] = [];
  for (const g of groups) { const m = readMeld(g, hs.okey); if (!m) return 'invalid_group'; melds.push(m); }
  const total = melds.reduce((s, m) => s + meldPoints(m), 0);
  const first = !hs.opened[seat];
  if (first) {
    if (total < hs.limit.points) return 'below_limit';
    if (hs.fromGround !== null && !all.includes(hs.fromGround)) return 'must_open_with_taken_tile';
  }
  if ((hs.hands[seat] as TileId[]).length - all.length < 1) return 'keep_one_tile';
  void config;
  return { melds, total, pairs: false, first };
}

export function planOpenPairs(hs: HandState, config: GameConfig, seat: Seat, pairs: readonly (readonly TileId[])[]): ErrorCode | OpenPlan {
  if (hs.opened[seat] && !hs.openedByPairs[seat]) return 'bad_action';
  if (pairs.length === 0) return 'bad_action';
  const all = pairs.flat();
  const bad = uniqueInHand(hs, seat, all);
  if (bad) return bad;
  const melds: PairMeld[] = [];
  for (const p of pairs) { const m = readPair(p, hs.okey); if (!m) return 'invalid_group'; melds.push(m); }
  const first = !hs.opened[seat];
  if (first) {
    if (melds.length < hs.limit.pairs) return 'pairs_below_limit';
    if (hs.fromGround !== null && !all.includes(hs.fromGround)) return 'must_open_with_taken_tile';
  }
  if ((hs.hands[seat] as TileId[]).length - all.length < 1) return 'keep_one_tile';
  void config;
  return { melds, total: melds.length, pairs: true, first };
}

/** Applies a validated opening plan: moves the tiles from the hand to the table and raises the limits when the table is "katlamalı". */
export function applyOpen(hs: HandState, config: GameConfig, seat: Seat, plan: OpenPlan, ids: readonly TileId[]): OnTable[] {
  const hand = hs.hands[seat] as TileId[];
  for (const id of ids) hand.splice(hand.indexOf(id), 1);
  const placed: OnTable[] = plan.melds.map((meld) => ({ id: hs.nextMeldId++, owner: seat, meld }));
  hs.melds.push(...placed);
  if (plan.first) {
    hs.opened[seat] = true;
    hs.openedByPairs[seat] = plan.pairs;
    if (config.fold) {
      if (plan.pairs) hs.limit.pairs = Math.max(hs.limit.pairs, plan.total + 1);
      else hs.limit.points = Math.max(hs.limit.points, plan.total + 1);
    }
  }
  return placed;
}

/** Processing ("işleme"): add one tile to a meld on the table. Only players who opened with sets/runs may do it. */
export function planAdd(hs: HandState, seat: Seat, tile: TileId, meldId: number): ErrorCode | { index: number; next: Meld } {
  if (!hs.opened[seat]) return 'not_opened';
  if (hs.openedByPairs[seat]) return 'pair_opener';
  const hand = hs.hands[seat] as TileId[];
  if (!hand.includes(tile)) return 'tile_not_in_hand';
  if (hand.length < 2) return 'keep_one_tile';
  const index = hs.melds.findIndex((m) => m.id === meldId);
  if (index < 0) return 'cannot_add';
  const next = extendMeld((hs.melds[index] as OnTable).meld, tile, hs.okey);
  if (!next) return 'cannot_add';
  return { index, next };
}

export interface Penalties { multiplier: number; deltas: number[] }

/**
 * Penalty points per seat (lower is better). A player who never opened takes 202; an opened player takes the value of the tiles left
 * (the real okey counts 25). The finisher takes 0, in teams the partner too. Finishing by throwing the real okey doubles, finishing
 * with pairs doubles, both multiply. A hand nobody finishes (pile empty) is counted without a multiplier and without an exemption.
 */
export function penalties101(config: GameConfig, hs: HandState, finisher: Seat | null, thrown: TileId | null): Penalties {
  const pairs = finisher !== null && hs.openedByPairs[finisher];
  const okeyThrow = thrown !== null && isWild(thrown, hs.okey);
  const multiplier = finisher === null ? 1 : (okeyThrow ? 2 : 1) * (pairs ? 2 : 1);
  const deltas = [0, 0, 0, 0];
  for (let s = 0; s < 4; s++) {
    if (finisher !== null && (s === finisher || (config.team && s === partnerOf(finisher)))) continue;
    const base = hs.opened[s] ? (hs.hands[s] as TileId[]).reduce((sum, id) => sum + leftoverPoints(id, hs.okey), 0) : UNOPENED_PENALTY;
    deltas[s] = base * multiplier;
  }
  return { multiplier, deltas };
}
