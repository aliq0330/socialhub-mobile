import type { Meld, PairMeld, TableMeld } from './melds.ts';
import { extendMeld, meldPoints, readMeld, readPair, swapOkey } from './melds.ts';
import { isWild, leftoverPoints } from './tiles.ts';
import type { Okey, TileId } from './tiles.ts';
import type { ErrorCode, GameConfig, HandState, OnTable, Seat } from './types.ts';
import { ADDS_PER_END, MAX_MULTIPLIER, OPEN_PAIRS, OPEN_POINTS, UNOPENED_PENALTY, WRONG_MOVE_PENALTY, partnerOf, teamOf } from './types.ts';

export const WINNER_BONUS = 101;

/**
 * Rule engine of 101 OKEY. Same tiles and indicator as classic, but a player must first OPEN: lay down sets/runs worth at least the
 * limit (101 points; in "katlamalı" tables each opening raises the limit for the next opener) or at least 5 pairs (çift açma).
 * After opening a player may add tiles to melds on the table (işleme). A tile taken from the ground by a player who has not opened
 * must be used to open in that same turn. A hand ends when a player throws their last tile.
 */
export function newLimits(): { points: number; pairs: number } { return { points: OPEN_POINTS, pairs: OPEN_PAIRS }; }

/** What a seat has to reach to open. In teams a partner's opening does not raise it. */
export const limitFor = (hs: HandState, seat: number): { points: number; pairs: number } => hs.teamLimits?.[teamOf(seat)] ?? hs.limit;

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
    if (total < limitFor(hs, seat).points) return 'below_limit';
    if (hs.fromGround !== null && !all.includes(hs.fromGround)) return 'must_open_with_taken_tile';
  }
  if ((hs.hands[seat] as TileId[]).length - all.length < 1) return 'keep_one_tile';
  void config;
  return { melds, total, pairs: false, first };
}

export function planOpenPairs(hs: HandState, config: GameConfig, seat: Seat, pairs: readonly (readonly TileId[])[]): ErrorCode | OpenPlan {
  // Opened with sets/runs: more pairs may be laid only once someone has opened with pairs (their pairs are on the table). A pair opener may always lay more.
  if (hs.opened[seat] && !hs.openedByPairs[seat] && !hs.melds.some((m) => m.meld.kind === 'pair')) return 'bad_action';
  if (pairs.length === 0) return 'bad_action';
  const all = pairs.flat();
  const bad = uniqueInHand(hs, seat, all);
  if (bad) return bad;
  const melds: PairMeld[] = [];
  for (const p of pairs) { const m = readPair(p, hs.okey); if (!m) return 'invalid_group'; melds.push(m); }
  const first = !hs.opened[seat];
  if (first) {
    if (melds.length < limitFor(hs, seat).pairs) return 'pairs_below_limit';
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
      if (config.team) hs.teamLimits ??= [{ ...hs.limit }, { ...hs.limit }];
      const rise = config.team ? limitFor(hs, seat + 1) : hs.limit;
      if (plan.pairs) rise.pairs = Math.max(rise.pairs, plan.total + 1);
      else rise.points = Math.max(rise.points, plan.total + 1);
    }
  }
  return placed;
}

export type End = 'low' | 'high';
export type Ends = Readonly<Record<string, number>>;
export const endKey = (meld: number, end: End): string => `${meld}:${end}`;

/** One tile onto a meld of the table: at most two at one end of a run in a turn (`ends`: what was added this turn). */
export function growMeld(m: { id: number; meld: TableMeld }, tile: TileId, okey: Okey, ends: Ends = {}): { next: Meld; end: End | null } | null {
  const isFull = (e: End): boolean => (ends[endKey(m.id, e)] ?? 0) >= ADDS_PER_END;
  const next = extendMeld(m.meld, tile, okey, { low: isFull('low'), high: isFull('high') });
  if (!next) return null;
  return { next, end: next.kind !== 'run' || m.meld.kind !== 'run' ? null : next.start < m.meld.start ? 'low' : 'high' };
}

/** "İşlek": the tile could be added to a meld right now (the okey is not counted: throwing it has a penalty of its own). */
export const isIslek = (melds: readonly { id: number; meld: TableMeld }[], tile: TileId, okey: Okey, ends: Ends = {}): boolean =>
  !isWild(tile, okey) && melds.some((m) => growMeld(m, tile, okey, ends) !== null);

export type AddPlan = { index: number; next: TableMeld; end: End | null; /** The okey the tile takes the place of; it goes to the hand. */ okey: TileId | null };

/** Processing ("işleme"): add one tile to a meld on the table, or take an okey out of it. Whoever has opened may do it, with pairs too. */
export function planAdd(hs: HandState, seat: Seat, tile: TileId, meldId: number): ErrorCode | AddPlan {
  if (!hs.opened[seat]) return 'not_opened';
  const hand = hs.hands[seat] as TileId[];
  if (!hand.includes(tile)) return 'tile_not_in_hand';
  const index = hs.melds.findIndex((m) => m.id === meldId);
  if (index < 0) return 'cannot_add';
  const m = hs.melds[index] as OnTable;
  const grown = growMeld(m, tile, hs.okey, hs.ends);
  if (grown) return hand.length < 2 ? 'keep_one_tile' : { index, ...grown, okey: null };
  const swap = swapOkey(m.meld, tile, hs.okey);
  if (swap) return { index, next: swap.next, end: null, okey: swap.okey };
  return extendMeld(m.meld, tile, hs.okey) ? 'two_per_end' : 'cannot_add';
}

/** Elden: the whole hand laid in the turn of its own opening, without adding a tile to a group, while nobody else, a partner neither, has opened. */
export const isElden = (hs: HandState, seat: Seat): boolean =>
  hs.undo !== null && !hs.undo.opened && hs.undo.added !== true && hs.opened.every((o, s) => o === (s === seat));

export interface Penalties { multiplier: number; deltas: number[] }

/**
 * Penalty points per seat (lower is better). A player who never opened takes 202; an opened player the value of the tiles left, doubled for who
 * opened with pairs, and every real okey left in the hand adds 101 on top. The finisher gets -101, in teams the partner 0.
 * Finishing by throwing the real okey, with pairs, or elden (`isElden`) doubles all of it; two or three of them
 * together count x4. The 101 for an okey in the hand is not multiplied. A hand nobody finishes (pile empty) has no winner and no multiplier.
 * What the hand itself brought (`hs.extra`: wrong moves, a record) stays with the player, also when the partner finishes.
 */
export function penalties101(config: GameConfig, hs: HandState, finisher: Seat | null, thrown: TileId | null, elden = false): Penalties {
  const pairs = finisher !== null && hs.openedByPairs[finisher];
  const okeyThrow = thrown !== null && isWild(thrown, hs.okey);
  const multiplier = finisher === null ? 1 : Math.min(MAX_MULTIPLIER, (okeyThrow ? 2 : 1) * (pairs ? 2 : 1) * (elden ? 2 : 1));
  const deltas = [0, 1, 2, 3].map((s) => {
    const extra = hs.extra[s] ?? 0;
    if (s === finisher) return extra - WINNER_BONUS * multiplier;
    if (config.team && finisher !== null && s === partnerOf(finisher)) return extra;
    if (!hs.opened[s]) return extra + UNOPENED_PENALTY * multiplier;
    const hand = hs.hands[s] as TileId[];
    const okeys = hand.filter((id) => isWild(id, hs.okey)).length;
    return extra + hand.reduce((sum, id) => sum + leftoverPoints(id, hs.okey), 0) * multiplier * (hs.openedByPairs[s] ? 2 : 1) + okeys * WRONG_MOVE_PENALTY;
  });
  return { multiplier, deltas };
}
