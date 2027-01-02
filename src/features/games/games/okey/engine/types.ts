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
  /** Only 101, "Ekstra Cezalı": every wrong move costs (a wrong add, a ground tile put back, a thrown tile the next player uses). Missing = normal. */
  strict?: boolean;
  /** Only 101, "Rekorlu": opening with 150+ points or 7+ pairs earns -101. Missing = off. */
  record?: boolean;
  /** Hands per game. */
  hands: number;
}

export const DEFAULT_HANDS = 3;
export const OPEN_POINTS = 101;
export const OPEN_PAIRS = 5;
export const UNOPENED_PENALTY = 202;
/** 101: dealt tiles of the starter (the others get one less), and the penalty for a wrong move / taking the hand back / an okey left in a hand. */
export const DEAL_101 = 22;
export const WRONG_MOVE_PENALTY = 101;
/** 101: finishing in several special ways at once (okey, pairs, elden) never counts more than this. */
export const MAX_MULTIPLIER = 4;
/** 101: tiles one may add to one end of a run in one turn. */
export const ADDS_PER_END = 2;
/** "Rekorlu": what an opening has to reach for the -101. */
export const RECORD_POINTS = 150;
export const RECORD_PAIRS = 7;
/** "Ekstra Cezalı": a thrown tile the next player uses costs its number times this. */
export const FED_TIMES = 10;
/** One turn lasts one minute; after the player opens, a fresh minute starts (adding and laying more is allowed in it). */
export const TURN_MS = 60_000;

export type Action =
  | { t: 'draw'; from: 'pile' | 'discard' }
  | { t: 'discard'; tile: TileId }
  /** Classic: finish by throwing `tile`; the other 14 must all be in sets/runs, or seven pairs. */
  | { t: 'finish'; tile: TileId }
  /** 101: open (or lay more melds) with groups of tile ids from the hand. */
  | { t: 'open'; groups: TileId[][] }
  /** 101: open with pairs (çift açma). */
  | { t: 'openPairs'; pairs: TileId[][] }
  /** 101: add one tile to a meld on the table (işleme), or lay the real tile in the place of an okey and take the okey. */
  | { t: 'add'; tile: TileId; meld: number }
  /**
   * 101 "Geri Topla": take back everything laid or added this turn (costs 101). With nothing laid it only puts the tile taken from
   * the ground back (free; 101 on a strict table) so the player can draw from the pile instead.
   */
  | { t: 'takeBack' };

export type ErrorCode =
  | 'bad_action' | 'not_your_turn' | 'wrong_phase' | 'game_over' | 'tile_not_in_hand' | 'pile_empty' | 'no_discard'
  | 'not_winning' | 'not_allowed_in_mode' | 'invalid_group' | 'below_limit' | 'pairs_below_limit' | 'must_open_with_taken_tile'
  | 'keep_one_tile' | 'must_use_taken_tile' | 'nothing_to_take_back' | 'not_opened' | 'cannot_add' | 'two_per_end' | 'already_opened_by_pairs' | 'duplicate_tile';

export interface OnTable { id: number; owner: Seat; meld: TableMeld }

export type FinishKind = 'normal' | 'okey' | 'pairs' | 'okey_pairs' | 'draw';

export interface HandSummary {
  handNo: number;
  finisher: Seat | null;
  kind: FinishKind;
  multiplier: number;
  /** True when the finisher laid the whole hand in one turn, adding nothing, before anybody else had opened (elden bitiş, 101): doubles. */
  elden?: boolean;
  /** Classic: points won (+) or lost (-). 101: penalty points (lower is better). Per seat. */
  deltas: number[];
  /** Every seat's tiles at the end of the hand (public once the hand is over). */
  hands: TileId[][];
}

export interface UndoPoint {
  seat: Seat;
  hand: TileId[];
  melds: OnTable[];
  nextMeldId: number;
  opened: boolean;
  openedByPairs: boolean;
  limit: { points: number; pairs: number };
  teamLimits?: { points: number; pairs: number }[];
  /** A tile was added to a group this turn (işleme): a finish in this turn is not elden. */
  added?: boolean;
  /** Points this turn's laying gave to somebody (an okey taken from their meld, a record): taken off again with it. */
  owed?: number[];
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
  /** Counts the turns of this hand (a discard passes the turn); the room clock uses it to tell one turn from the next. */
  turnNo: number;
  phase: 'draw' | 'act';
  starter: Seat;
  opened: boolean[];
  openedByPairs: boolean[];
  limit: { points: number; pairs: number };
  /** Katlamalı in teams: what each team has to reach; only the rivals' openings raise it. Missing = `limit` is for everybody. */
  teamLimits?: { points: number; pairs: number }[];
  /** 101: tiles added this turn, by meld and end (`3:high`). */
  ends?: Record<string, number>;
  /** The tile the current player took from the ground this turn (101 rule: it must be used to open, or to add to a meld). */
  fromGround: TileId | null;
  /** 101: penalty points collected during this hand (wrong open, wrong add, geri topla), per seat; added to the result. */
  extra: number[];
  /** 101: the state before the current player first laid something this turn, so "Geri Topla" can undo it. null = nothing laid. */
  undo: UndoPoint | null;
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

export type PenaltyReason = 'wrong_open' | 'wrong_add' | 'take_back' | 'islek' | 'okey_throw' | 'okey_taken' | 'ground_back' | 'fed';

export type PublicEvent =
  | { e: 'draw'; seat: Seat; from: 'pile' | 'discard'; tile?: TileId }
  | { e: 'discard'; seat: Seat; tile: TileId }
  | { e: 'open'; seat: Seat; melds: OnTable[]; total: number; pairs: boolean }
  | { e: 'add'; seat: Seat; tile: TileId; meld: number }
  | { e: 'penalty'; seat: Seat; points: number; reason: PenaltyReason }
  /** "Rekorlu": a record opening, -101. */
  | { e: 'record'; seat: Seat; points: number }
  /** 101: `seat` laid the real tile and took the okey out of a meld of `owner`. */
  | { e: 'okeyTaken'; seat: Seat; owner: Seat; tile: TileId; meld: number }
  | { e: 'takeBack'; seat: Seat; ground: boolean }
  | { e: 'handOver'; summary: HandSummary }
  | { e: 'gameOver' }
  | { e: 'handStart'; handNo: number };

export type ApplyResult = { ok: true; events: PublicEvent[] } | { ok: false; error: ErrorCode };

export const teamOf = (seat: number): 0 | 1 => (seat % 2) as 0 | 1;
export const partnerOf = (seat: number): Seat => ((seat + 2) % 4) as Seat;
export const nextSeat = (seat: number): Seat => ((seat + 1) % 4) as Seat;
export const prevSeat = (seat: number): Seat => ((seat + 3) % 4) as Seat;
