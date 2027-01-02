import { checkClassicFinish, classicDeltas } from './classic.ts';
import { configError } from './config.ts';
import { applyOpen, endKey, isElden, isIslek, newLimits, penalties101, planAdd, planOpen, planOpenPairs } from './e101.ts';
import type { Rng, TileId } from './tiles.ts';
import { deal, isWild, leftoverPoints } from './tiles.ts';
import type { Action, ApplyResult, ErrorCode, FinishKind, GameConfig, GameState, HandState, HandSummary, Mode, PenaltyReason, PublicEvent, Seat } from './types.ts';
import { DEAL_101, FED_TIMES, RECORD_PAIRS, RECORD_POINTS, WRONG_MOVE_PENALTY, nextSeat, partnerOf, prevSeat } from './types.ts';

/**
 * The game: one state object (plain JSON, so it can be stored and restored), changed only by `applyAction`. This is the single
 * judge of every move; the server calls it for people and for bots alike. Nothing here knows about sockets, accounts or screens.
 */
export function newHandState(rng: Rng, starter: Seat, mode: Mode = 'classic'): HandState {
  const e101 = mode === 'e101';
  // 101: 22 tiles for the starter, 21 for the others (85 dealt + the indicator, 20 left in the pile); classic: 15/14.
  const d = deal(rng, starter, 4, e101 ? DEAL_101 : 15);
  // 101: a run may not go 12-13-1.
  const okey = e101 ? { ...d.okey, runWrap: false } : d.okey;
  return {
    hands: d.hands, pile: d.pile, indicator: d.indicator, okey,
    discards: [[], [], [], []], taken: [[], [], [], []], melds: [], nextMeldId: 1,
    turn: starter, turnNo: 0, phase: 'act', starter,
    opened: [false, false, false, false], openedByPairs: [false, false, false, false],
    limit: newLimits(), fromGround: null, extra: [0, 0, 0, 0], undo: null, over: null,
  };
}

export function newGame(config: GameConfig, rng: Rng, firstStarter: Seat = 0): GameState {
  const bad = configError(config);
  if (bad) throw new Error(`invalid table rules: ${bad}`);
  return { config, handNo: 1, scores: [0, 0, 0, 0], history: [], hand: newHandState(rng, firstStarter, config.mode), status: 'playing', version: 0 };
}

/** Starts the next hand after `handOver`. The starter moves one seat on. */
export function startNextHand(g: GameState, rng: Rng): PublicEvent[] {
  if (g.status !== 'handOver') return [];
  g.handNo += 1;
  g.hand = newHandState(rng, nextSeat(g.hand.starter), g.config.mode);
  g.status = 'playing';
  g.version += 1;
  return [{ e: 'handStart', handNo: g.handNo }];
}

function endHand(g: GameState, finisher: Seat | null, kind: FinishKind, thrown: TileId | null, events: PublicEvent[], elden = false): void {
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
    const p = penalties101(g.config, hs, finisher, thrown, elden);
    deltas = p.deltas; multiplier = p.multiplier;
  }
  const summary: HandSummary = { handNo: g.handNo, finisher, kind, multiplier, ...(elden ? { elden: true } : {}), deltas, hands: hs.hands.map((h) => h.slice()) };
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

/** Reasons that make an opening a wrong opening (101 penalty) instead of a plain rejected message. */
const WRONG_OPEN: ReadonlySet<ErrorCode> = new Set<ErrorCode>(['invalid_group', 'below_limit', 'pairs_below_limit', 'must_open_with_taken_tile', 'already_opened_by_pairs']);

function penalise(hs: HandState, seat: Seat, reason: PenaltyReason, events: PublicEvent[], points = WRONG_MOVE_PENALTY): void {
  hs.extra[seat] = (hs.extra[seat] ?? 0) + points;
  events.push({ e: 'penalty', seat, points, reason });
}
/** Points that go away again when the turn's laying is taken back. */
function owe(hs: HandState, seat: Seat, points: number): void {
  if (!hs.undo) return;
  hs.undo.owed ??= [0, 0, 0, 0];
  hs.undo.owed[seat] = (hs.undo.owed[seat] ?? 0) + points;
}

/** Remembers the state before the first thing a player lays this turn, so "Geri Topla" can undo the turn's laying. */
function markUndo(hs: HandState, seat: Seat): void {
  if (hs.undo) return;
  hs.undo = {
    seat, hand: (hs.hands[seat] as TileId[]).slice(), melds: JSON.parse(JSON.stringify(hs.melds)) as typeof hs.melds, nextMeldId: hs.nextMeldId,
    opened: hs.opened[seat] as boolean, openedByPairs: hs.openedByPairs[seat] as boolean, limit: { ...hs.limit },
    ...(hs.teamLimits ? { teamLimits: hs.teamLimits.map((x) => ({ ...x })) } : {}),
  };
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
      if (mode === 'e101' && hs.fromGround !== null && hand.includes(hs.fromGround)) {
        // The tile taken from the ground must be used in this turn: to open (not opened yet) or to add to a meld (already opened).
        return fail(hs.opened[seat] ? 'must_use_taken_tile' : 'must_open_with_taken_tile');
      }
      const elden = mode === 'e101' && isElden(hs, seat);
      hand.splice(hand.indexOf(action.tile), 1);
      (hs.discards[seat] as TileId[]).push(action.tile);
      events.push({ e: 'discard', seat, tile: action.tile });
      if (mode === 'e101') {
        // The last tile may be anything: it ends the hand.
        if (hand.length > 0 && isWild(action.tile, hs.okey)) penalise(hs, seat, 'okey_throw', events);
        else if (hand.length > 0 && isIslek(hs.melds, action.tile, hs.okey, hs.ends)) penalise(hs, seat, 'islek', events);
        // Strict table: whoever threw the tile this player took and laid pays for it.
        if (g.config.strict && hs.fromGround !== null) penalise(hs, prevSeat(seat), 'fed', events, leftoverPoints(hs.fromGround, hs.okey) * FED_TIMES);
      }
      hs.fromGround = null;
      hs.undo = null;
      delete hs.ends;
      if (mode === 'e101' && hand.length === 0) {
        endHand(g, seat, pass101Kind(hs, seat, action.tile), action.tile, events, elden);
        break;
      }
      hs.turn = nextSeat(seat);
      hs.turnNo += 1;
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
      if (typeof plan === 'string') {
        // A wrong opening is allowed to be tried: nothing is laid, the tiles stay in the hand, the player takes 101.
        if (WRONG_OPEN.has(plan)) { penalise(hs, seat, 'wrong_open', events); break; }
        return fail(plan);
      }
      markUndo(hs, seat);
      const placed = applyOpen(hs, g.config, seat, plan, groups.flat());
      events.push({ e: 'open', seat, melds: placed, total: plan.total, pairs: plan.pairs });
      if (g.config.record && plan.first && plan.total >= (plan.pairs ? RECORD_PAIRS : RECORD_POINTS)) {
        hs.extra[seat] = (hs.extra[seat] ?? 0) - WRONG_MOVE_PENALTY;
        owe(hs, seat, -WRONG_MOVE_PENALTY);
        events.push({ e: 'record', seat, points: -WRONG_MOVE_PENALTY });
      }
      break;
    }
    case 'add': {
      if (mode !== 'e101') return fail('not_allowed_in_mode');
      if (hs.phase !== 'act') return fail('wrong_phase');
      const plan = planAdd(hs, seat, action.tile, action.meld);
      if (typeof plan === 'string') {
        // The tile stays in the hand; only a strict table takes points for the try.
        if (plan === 'cannot_add' && g.config.strict) { penalise(hs, seat, 'wrong_add', events); break; }
        return fail(plan);
      }
      markUndo(hs, seat);
      if (hs.undo) hs.undo.added = true;
      hand.splice(hand.indexOf(action.tile), 1);
      const target = hs.melds[plan.index];
      if (target) target.meld = plan.next;
      if (plan.end) hs.ends = { ...hs.ends, [endKey(action.meld, plan.end)]: (hs.ends?.[endKey(action.meld, plan.end)] ?? 0) + 1 };
      events.push({ e: 'add', seat, tile: action.tile, meld: action.meld });
      if (plan.okey !== null && target) {
        const { owner } = target;
        hand.push(plan.okey);
        events.push({ e: 'okeyTaken', seat, owner, tile: plan.okey, meld: action.meld });
        if (owner !== seat && !(g.config.team && owner === partnerOf(seat))) {
          penalise(hs, owner, 'okey_taken', events);
          owe(hs, owner, WRONG_MOVE_PENALTY);
        }
      }
      break;
    }
    case 'takeBack': {
      if (mode !== 'e101') return fail('not_allowed_in_mode');
      if (hs.phase !== 'act') return fail('wrong_phase');
      if (hs.undo) {
        // Geri Topla: everything laid or added this turn goes back to the hand, and it costs 101.
        const u = hs.undo;
        hs.hands[seat] = u.hand.slice();
        hs.melds = JSON.parse(JSON.stringify(u.melds)) as typeof hs.melds;
        hs.nextMeldId = u.nextMeldId;
        hs.opened[seat] = u.opened;
        hs.openedByPairs[seat] = u.openedByPairs;
        hs.limit = { ...u.limit };
        if (u.teamLimits) hs.teamLimits = u.teamLimits.map((x) => ({ ...x })); else delete hs.teamLimits;
        u.owed?.forEach((n, s) => { hs.extra[s] = (hs.extra[s] ?? 0) - n; });
        delete hs.ends;
        hs.undo = null;
        events.push({ e: 'takeBack', seat, ground: false });
        penalise(hs, seat, 'take_back', events);
        break;
      }
      const gt = hs.fromGround;
      if (gt !== null && hand.includes(gt)) {
        // Nothing laid: the tile from the ground goes back where it came from (free, 101 on a strict table) and the player draws from the pile instead.
        hand.splice(hand.indexOf(gt), 1);
        (hs.discards[prevSeat(seat)] as TileId[]).push(gt);
        const tk = hs.taken[seat] as TileId[];
        const at = tk.lastIndexOf(gt);
        if (at >= 0) tk.splice(at, 1);
        hs.fromGround = null;
        hs.phase = 'draw';
        events.push({ e: 'takeBack', seat, ground: true });
        if (g.config.strict) penalise(hs, seat, 'ground_back', events);
        break;
      }
      return fail('nothing_to_take_back');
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

/**
 * The simplest legal move for the player to move (used when a bot's pick is refused and when a person's clock runs out): draw from
 * the pile; put back a tile taken from the ground that cannot be used; else throw a tile that was not just taken.
 */
export function safeMove(game: GameState, seat: Seat): Action {
  const hs = game.hand;
  if (hs.phase === 'draw') return { t: 'draw', from: 'pile' };
  const hand = hs.hands[seat] as TileId[];
  if (game.config.mode === 'e101' && hs.fromGround !== null && hand.includes(hs.fromGround)) return { t: 'takeBack' };
  const rest = [...hand].reverse().filter((t) => t !== hs.fromGround);
  const free = game.config.mode === 'e101' && hand.length > 1 ? rest.find((t) => !isWild(t, hs.okey) && !isIslek(hs.melds, t, hs.okey, hs.ends)) : undefined;
  const pick = free ?? rest[0] ?? (hand[hand.length - 1] as TileId);
  return { t: 'discard', tile: pick };
}
