import type { TableMeld } from './melds.ts';
import type { Okey, TileId } from './tiles.ts';

export type Mode = 'classic' | 'e101';
export type Seat = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = [0, 1, 2, 3];

/** Table rules, fixed when the table is created and never changed during the game (stored in the game history too). */
export interface GameConfig {
  mode: Mode;
  /** false = every player for themselves (tekli), true = two teams, partners sit opposite (eşli): seats 0+2 against 1+3. */
  team: boolean;
  /** Only 101: the opening limit rises with each opening (katlamalı). Always false in classic. */
  fold: boolean;
  /** true = the assistant (Düz Diz, Çift Diz, Otomatik Diz, Düz Say, Çift Say) is available (yardımlı). */
  assisted: boolean;
  /** Hands per game. */
  hands: number;
}

export const DEFAULT_HANDS = 3;
export const OPEN_POINTS = 101;
export const OPEN_PAIRS = 5;
export const UNOPENED_PENALTY = 202;

export type Action =
  | { t: 'draw'; from: 'pile' | 'discard' }
  | { t: 'discard'; tile: TileId }
  /** Classic: finish by throwing `tile`; the other 14 must all be in sets/runs, or seven pairs. */
  | { t: 'finish'; tile: TileId }
  /** 101: open (or lay more melds) with groups of tile ids from the hand. */
  | { t: 'open'; groups: TileId[][] }
  /** 101: open with pairs (çift açma). */
  | { t: 'openPairs'; pairs: TileId[][] }
  /** 101: add one tile to a meld on the table (işleme). */
  | { t: 'add'; tile: TileId; meld: number };

export type ErrorCode =
  | 'bad_action' | 'not_your_turn' | 'wrong_phase' | 'game_over' | 'tile_not_in_hand' | 'pile_empty' | 'no_discard'
  | 'not_winning' | 'not_allowed_in_mode' | 'invalid_group' | 'below_limit' | 'pairs_below_limit' | 'must_open_with_taken_tile'
  | 'keep_one_tile' | 'not_opened' | 'cannot_add' | 'pair_opener' | 'already_opened_by_pairs' | 'duplicate_tile';

export interface OnTable { id: number; owner: Seat; meld: TableMeld }

export type FinishKind = 'normal' | 'okey' | 'pairs' | 'okey_pairs' | 'draw';

export interface HandSummary {
  handNo: number;
  finisher: Seat | null;
  kind: FinishKind;
  multiplier: number;
  /** Classic: points won (+) or lost (-). 101: penalty points (lower is better). Per seat. */
  deltas: number[];
  /** Every seat's tiles at the end of the hand (public once the hand is over). */
  hands: TileId[][];
}

export interface HandState {
  hands: TileId[][];
  pile: TileId[];
  indicator: TileId;
  okey: Okey;
  /** discards[s] = tiles thrown by seat s, last = top. The next seat (s+1) may take the top. */
  discards: TileId[][];
  /** Public record of the tiles each seat took from the previous seat's discards. */
  taken: TileId[][];
  melds: OnTable[];
  nextMeldId: number;
  turn: Seat;
  phase: 'draw' | 'act';
  starter: Seat;
  opened: boolean[];
  openedByPairs: boolean[];
  limit: { points: number; pairs: number };
  /** The tile the current player took from the ground this turn (101 rule: it must be used to open). */
  fromGround: TileId | null;
  over: HandSummary | null;
}

export interface GameState {
  config: GameConfig;
  handNo: number;
  /** Per seat, over all finished hands. */
  scores: number[];
  history: HandSummary[];
  hand: HandState;
  status: 'playing' | 'handOver' | 'gameOver';
  /** Increases on every accepted action, so a late or duplicate message can be told from the current state. */
  version: number;
}

export type PublicEvent =
  | { e: 'draw'; seat: Seat; from: 'pile' | 'discard'; tile?: TileId }
  | { e: 'discard'; seat: Seat; tile: TileId }
  | { e: 'open'; seat: Seat; melds: OnTable[]; total: number; pairs: boolean }
  | { e: 'add'; seat: Seat; tile: TileId; meld: number }
  | { e: 'handOver'; summary: HandSummary }
  | { e: 'gameOver' }
  | { e: 'handStart'; handNo: number };

export type ApplyResult = { ok: true; events: PublicEvent[] } | { ok: false; error: ErrorCode };

export const teamOf = (seat: number): 0 | 1 => (seat % 2) as 0 | 1;
export const partnerOf = (seat: number): Seat => ((seat + 2) % 4) as Seat;
export const nextSeat = (seat: number): Seat => ((seat + 1) % 4) as Seat;
export const prevSeat = (seat: number): Seat => ((seat + 3) % 4) as Seat;
