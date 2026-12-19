import { checkClassicFinish, classicDeltas } from './classic.ts';
import { configError } from './config.ts';
import { applyOpen, newLimits, penalties101, planAdd, planOpen, planOpenPairs } from './e101.ts';
import type { Rng, TileId } from './tiles.ts';
import { deal, isWild } from './tiles.ts';
import type { Action, ApplyResult, ErrorCode, FinishKind, GameConfig, GameState, HandState, HandSummary, PublicEvent, Seat } from './types.ts';
import { nextSeat, prevSeat } from './types.ts';

/**
 * The game: one state object (plain JSON, so it can be stored and restored), changed only by `applyAction`. This is the single
 * judge of every move; the server calls it for people and for bots alike. Nothing here knows about sockets, accounts or screens.
 */
export function newHandState(rng: Rng, starter: Seat): HandState {
  const d = deal(rng, starter);
  return {
    hands: d.hands, pile: d.pile, indicator: d.indicator, okey: d.okey,
    discards: [[], [], [], []], taken: [[], [], [], []], melds: [], nextMeldId: 1,
    turn: starter, phase: 'act', starter,
    opened: [false, false, false, false], openedByPairs: [false, false, false, false],
    limit: newLimits(), fromGround: null, over: null,
  };
}

export function newGame(config: GameConfig, rng: Rng, firstStarter: Seat = 0): GameState {
  const bad = configError(config);
  if (bad) throw new Error(`invalid table rules: ${bad}`);
  return { config, handNo: 1, scores: [0, 0, 0, 0], history: [], hand: newHandState(rng, firstStarter), status: 'playing', version: 0 };
}

/** Starts the next hand after `handOver`. The starter moves one seat on. */
export function startNextHand(g: GameState, rng: Rng): PublicEvent[] {
  if (g.status !== 'handOver') return [];
  g.handNo += 1;
  g.hand = newHandState(rng, nextSeat(g.hand.starter));
  g.status = 'playing';
  g.version += 1;
  return [{ e: 'handStart', handNo: g.handNo }];
}

function endHand(g: GameState, finisher: Seat | null, kind: FinishKind, thrown: TileId | null, events: PublicEvent[]): void {
  const hs = g.hand;
  let deltas: number[];
  let multiplier = 1;
  if (g.config.mode === 'classic') {
    if (finisher === null) deltas = [0, 0, 0, 0];
    else {
      multiplier = kind === 'okey_pairs' ? 4 : kind === 'okey' || kind === 'pairs' ? 2 : 1;
      deltas = classicDeltas(g.config, finisher, multiplier);
    }
  } else {
    const p = penalties101(g.config, hs, finisher, thrown);
    deltas = p.deltas; multiplier = p.multiplier;
  }
  const summary: HandSummary = { handNo: g.handNo, finisher, kind, multiplier, deltas, hands: hs.hands.map((h) => h.slice()) };
  hs.over = summary;
  g.history.push(summary);
  for (let s = 0; s < 4; s++) g.scores[s] = (g.scores[s] as number) + (deltas[s] as number);
  events.push({ e: 'handOver', summary });
  if (g.handNo >= g.config.hands) { g.status = 'gameOver'; events.push({ e: 'gameOver' }); } else g.status = 'handOver';
}

function pass101Kind(hs: HandState, finisher: Seat, thrown: TileId): FinishKind {
  const okey = isWild(thrown, hs.okey);
  const pairs = hs.openedByPairs[finisher];
  return okey && pairs ? 'okey_pairs' : okey ? 'okey' : pairs ? 'pairs' : 'normal';
}

/** The one entry point for a move. Validates first, changes the state only when the move is legal. */
export function applyAction(g: GameState, seat: Seat, action: Action): ApplyResult {
  if (g.status !== 'playing') return { ok: false, error: 'game_over' };
  const hs = g.hand;
  if (hs.turn !== seat) return { ok: false, error: 'not_your_turn' };
  const events: PublicEvent[] = [];
  const hand = hs.hands[seat] as TileId[];
  const fail = (error: ErrorCode): ApplyResult => ({ ok: false, error });
  const mode = g.config.mode;

  switch (action.t) {
    case 'draw': {
      if (hs.phase !== 'draw') return fail('wrong_phase');
      if (action.from === 'pile') {
        const tile = hs.pile.pop();
        if (tile === undefined) return fail('pile_empty');
        hand.push(tile);
        events.push({ e: 'draw', seat, from: 'pile' });
      } else {
        const from = prevSeat(seat);
        const tile = (hs.discards[from] as TileId[]).pop();
        if (tile === undefined) return fail('no_discard');
        hand.push(tile);
        (hs.taken[seat] as TileId[]).push(tile);
        hs.fromGround = tile;
        events.push({ e: 'draw', seat, from: 'discard', tile });
      }
      hs.phase = 'act';
      break;
    }
    case 'discard': {
      if (hs.phase !== 'act') return fail('wrong_phase');
      if (!hand.includes(action.tile)) return fail('tile_not_in_hand');
      if (mode === 'e101') {
        if (hs.fromGround !== null && !hs.opened[seat]) return fail('must_open_with_taken_tile');
        if (hs.fromGround === action.tile) return fail('bad_action');
      }
      hand.splice(hand.indexOf(action.tile), 1);
      (hs.discards[seat] as TileId[]).push(action.tile);
      events.push({ e: 'discard', seat, tile: action.tile });
      hs.fromGround = null;
      if (mode === 'e101' && hand.length === 0) {
        endHand(g, seat, pass101Kind(hs, seat, action.tile), action.tile, events);
        break;
      }
      hs.turn = nextSeat(seat);
      hs.phase = 'draw';
      if (hs.pile.length === 0) endHand(g, null, 'draw', null, events);
      break;
    }
    case 'finish': {
      if (mode !== 'classic') return fail('not_allowed_in_mode');
      if (hs.phase !== 'act') return fail('wrong_phase');
      const r = checkClassicFinish(hs, seat, action.tile);
      if (typeof r === 'string') return fail(r);
      hand.splice(hand.indexOf(action.tile), 1);
      (hs.discards[seat] as TileId[]).push(action.tile);
      events.push({ e: 'discard', seat, tile: action.tile });
      endHand(g, seat, r.kind, action.tile, events);
      break;
    }
    case 'open':
    case 'openPairs': {
      if (mode !== 'e101') return fail('not_allowed_in_mode');
      if (hs.phase !== 'act') return fail('wrong_phase');
      const groups = action.t === 'open' ? action.groups : action.pairs;
      const plan = action.t === 'open' ? planOpen(hs, g.config, seat, groups) : planOpenPairs(hs, g.config, seat, groups);
      if (typeof plan === 'string') return fail(plan);
      const placed = applyOpen(hs, g.config, seat, plan, groups.flat());
      events.push({ e: 'open', seat, melds: placed, total: plan.total, pairs: plan.pairs });
      break;
    }
    case 'add': {
      if (mode !== 'e101') return fail('not_allowed_in_mode');
      if (hs.phase !== 'act') return fail('wrong_phase');
      const plan = planAdd(hs, seat, action.tile, action.meld);
      if (typeof plan === 'string') return fail(plan);
      hand.splice(hand.indexOf(action.tile), 1);
      const target = hs.melds[plan.index];
      if (target) target.meld = plan.next;
      events.push({ e: 'add', seat, tile: action.tile, meld: action.meld });
      break;
    }
    default:
      return fail('bad_action');
  }
  g.version += 1;
  return { ok: true, events };
}

/** Team totals (seats 0+2 and 1+3); in a game for singles the per-seat scores are the result. */
export function teamTotals(g: GameState): [number, number] {
  const s = g.scores;
  return [(s[0] as number) + (s[2] as number), (s[1] as number) + (s[3] as number)];
}

/** Seats of the winner(s) after `gameOver`: highest total in classic, lowest in 101; a tie shares the win. */
export function gameWinners(g: GameState): Seat[] {
  const better = g.config.mode === 'classic' ? (a: number, b: number) => a > b : (a: number, b: number) => a < b;
  if (g.config.team) {
    const [a, b] = teamTotals(g);
    if (a === b) return [0, 1, 2, 3];
    const winTeam = better(a, b) ? 0 : 1;
    return ([0, 1, 2, 3] as Seat[]).filter((s) => s % 2 === winTeam);
  }
  let best = g.scores[0] as number;
  for (const x of g.scores) if (better(x, best)) best = x;
  return ([0, 1, 2, 3] as Seat[]).filter((s) => g.scores[s] === best);
}
