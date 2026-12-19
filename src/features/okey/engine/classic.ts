import { findFinish } from './solver.ts';
import { isWild } from './tiles.ts';
import type { TileId } from './tiles.ts';
import type { ErrorCode, FinishKind, GameConfig, HandState, Seat } from './types.ts';
import { partnerOf } from './types.ts';

/**
 * Rule engine of CLASSIC OKEY (4 players, 106 tiles, one indicator). A hand is won by throwing the 15th tile face down so that the
 * other 14 tiles are all in sets/runs, or form seven pairs. There is no opening and no processing in this mode.
 */
export const CLASSIC_BASE_POINTS = 2;

export interface ClassicFinish { kind: FinishKind; multiplier: number }

/** Checks a finishing move. `tile` is the tile thrown. Pure: it does not change the hand. */
export function checkClassicFinish(hs: HandState, seat: Seat, tile: TileId): ErrorCode | ClassicFinish {
  const hand = hs.hands[seat] as TileId[];
  if (hand.length !== 15) return 'wrong_phase';
  if (!hand.includes(tile)) return 'tile_not_in_hand';
  const wins = findFinish(hand, hs.okey).filter((f) => f.discard === tile);
  if (wins.length === 0) return 'not_winning';
  const byPairs = wins.every((w) => w.byPairs) ;
  const okeyThrow = isWild(tile, hs.okey);
  // if the hand can finish both ways the player gets the plain way (no bonus) unless only pairs work
  const kind: FinishKind = okeyThrow ? (byPairs ? 'okey_pairs' : 'okey') : byPairs ? 'pairs' : 'normal';
  return { kind, multiplier: (okeyThrow ? 2 : 1) * (byPairs ? 2 : 1) };
}

/** Points won (+) and lost (-) per seat. Zero-sum: alone the winner takes from all three, in teams both partners win from both opponents. */
export function classicDeltas(config: GameConfig, finisher: Seat, multiplier: number): number[] {
  const p = CLASSIC_BASE_POINTS * multiplier;
  const d = [0, 0, 0, 0];
  for (let s = 0; s < 4; s++) {
    if (s === finisher) d[s] = config.team ? p : 3 * p;
    else if (config.team && s === partnerOf(finisher)) d[s] = p;
    else d[s] = -p;
  }
  return d;
}
