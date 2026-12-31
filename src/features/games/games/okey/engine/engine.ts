import {
  applyAction, botAction, gameWinners, makeConfig, newGame, parseAction, safeMove, startNextHand, teamTotals, thinkTime, viewFor, TURN_MS,
  type OkeyBotLevel, type OkeyGame, type PlayerView, type PublicEvent, type Seat,
} from '../rules.ts';
import { RuleError } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';
import { openingsAfter, type Opening } from './openings.ts';

/**
 * Okey and 101 Okey at the shared table (docs/OKEY.md). The rules are Okey's own engine (`game.ts`); this file only knows who sits where, whose clock
 * runs and when the computer plays: in an empty chair (`cpu:1`..), for somebody who left, and for somebody who let two turns in a row run out, until
 * they move again.
 */
export const BREAK_MS = 14_000;
/** Turns missed in a row before the computer plays the chair. */
export const MISSES = 2;

export interface TurnClock { hand: number; turn: number; endsAt: number; /** The fresh minute after opening (101) has been given. */ fresh: boolean }

export interface State {
  /** The people of the room, and the four chairs in turn order. */
  players: string[];
  seats: string[];
  game: OkeyGame;
  bots: OkeyBotLevel;
  phase: 'play' | 'break' | 'done';
  clock: TurnClock | null;
  /** End of the pause between two hands. */
  until: number | null;
  misses: Record<string, number>;
  /** The computer plays for them. */
  asleep: string[];
  gone: string[];
  ready: string[];
  /** The only one still there won without playing on. */
  walkover: string | null;
  /** What everybody has to be told in words (penalties, a tile put back). */
  log: { seq: number; e: PublicEvent }[];
  seq: number;
  /** 101: what every chair opened with in this hand. Missing in a match that began before 2026-12-31. */
  openings?: Opening[];
}

export interface View {
  /** What my chair may see; a spectator sees the table from the first chair, without its tiles. */
  table: PlayerView;
  /** My chair, null for a spectator. */
  seat: Seat | null;
  seats: string[];
  bots: OkeyBotLevel;
  phase: State['phase'];
  /** Only while a person's minute runs, ms since the epoch. */
  turnEndsAt: number | null;
  asleep: string[];
  gone: string[];
  ready: string[];
  log: State['log'];
  /** 101: what every chair opened with in this hand; missing from an older server. */
  openings?: Opening[];
  /** Everybody who won, when the match is over (computers too). */
  winners: string[];
}

export const isCpu = (id: string): boolean => id.startsWith('cpu:');
const auto = (s: State, id: string): boolean => isCpu(id) || s.gone.includes(id) || s.asleep.includes(id);
const levelOf = (s: State, id: string): OkeyBotLevel => (isCpu(id) ? s.bots : 'medium');
const copy = (g: OkeyGame): OkeyGame => JSON.parse(JSON.stringify(g)) as OkeyGame;
const TOLD: ReadonlySet<PublicEvent['e']> = new Set<PublicEvent['e']>(['penalty', 'takeBack', 'record', 'okeyTaken']);

/** Points for the ranking, more is better: in 101 the penalty points count against you, and partners have one score. */
function scoresOf(s: State): Record<string, number> {
  const { game: g } = s;
  const teams = teamTotals(g);
  const mine = (id: string): number => {
    const seat = s.seats.indexOf(id);
    const n = g.config.team ? teams[seat % 2]! : g.scores[seat]!;
    return g.config.mode === 'e101' ? -n || 0 : n;
  };
  const all = Object.fromEntries(s.players.map((p) => [p, mine(p)]));
  if (s.walkover) {
    const side = sideOf(s, s.walkover);
    const top = Math.max(...Object.values(all)) + 1;
    for (const p of side) if (p in all) all[p] = top;
  }
  return all;
}
const sideOf = (s: State, id: string): string[] => { const i = s.seats.indexOf(id); return s.game.config.team ? [s.seats[i]!, s.seats[(i + 2) % 4]!] : [id]; };
export function winnersOf(s: State): string[] {
  if (s.walkover) return sideOf(s, s.walkover);
  return s.game.status === 'gameOver' ? gameWinners(s.game).map((i) => s.seats[i]!) : [];
}

/** Whose minute it is. A turn has one minute; whoever opens gets a fresh one for adding and laying more. */
function clocked(s: State, now: number): State {
  const hs = s.game.hand;
  const id = s.seats[hs.turn]!;
  if (s.phase !== 'play' || auto(s, id)) return { ...s, clock: null };
  const opened = hs.opened[hs.turn] === true;
  const c = s.clock;
  if (!c || c.hand !== s.game.handNo || c.turn !== hs.turnNo) return { ...s, clock: { hand: s.game.handNo, turn: hs.turnNo, endsAt: now + TURN_MS, fresh: opened } };
  return !c.fresh && opened ? { ...s, clock: { ...c, endsAt: now + TURN_MS, fresh: true } } : s;
}

function step(old: State, ctx: RefereeContext, event: string): Step<State> {
  const s: State = { ...clocked(old, ctx.now), until: old.phase === 'break' ? old.until ?? ctx.now + BREAK_MS : null };
  const over = s.phase === 'done';
  const all = over ? winnersOf(s) : [];
  // Sides win together, also when their opponents are computers; everybody for themselves keeps the rule of the best score.
  const winners = over && s.game.config.team && all.length < 4 ? all.filter((p) => s.players.includes(p)) : undefined;
  const turn = s.seats[s.game.hand.turn]!;
  return {
    state: s, phase: s.phase, round: s.game.handNo, scores: scoresOf(s), winners, event, done: over, absent: s.asleep,
    deadline: over ? null : s.phase === 'break' ? s.until : s.clock ? s.clock.endsAt : ctx.now + thinkTime(levelOf(s, turn), ctx.rand),
  };
}

const phaseOf = (g: OkeyGame): State['phase'] => (g.status === 'gameOver' ? 'done' : g.status === 'handOver' ? 'break' : 'play');
const told = (s: State, events: readonly PublicEvent[]): State => {
  let { seq } = s;
  const log = [...s.log, ...events.filter((e) => TOLD.has(e.e)).map((e) => ({ seq: (seq += 1), e }))].slice(-12);
  return { ...s, log, seq };
};
const after = (s: State, game: OkeyGame, events: readonly PublicEvent[]): State => told({ ...s, game, phase: phaseOf(game), ready: [], openings: openingsAfter(s.openings, events, game.hand.opened) }, events);

function nextHand(s: State, ctx: RefereeContext): Step<State> {
  const game = copy(s.game);
  startNextHand(game, ctx.rand);
  return step({ ...s, game, phase: phaseOf(game), ready: [], clock: null, openings: openingsAfter(undefined, [], []) }, ctx, 'NEXT_HAND');
}

/** The computer's move for the chair whose turn it is; a move the rules refuse becomes the simplest legal one. */
function computer(game: OkeyGame, level: OkeyBotLevel, rand: () => number): PublicEvent[] {
  const seat = game.hand.turn;
  let r = applyAction(game, seat, botAction(viewFor(game, seat), level, rand));
  if (!r.ok) r = applyAction(game, seat, safeMove(game, seat));
  if (!r.ok) throw new Error(`okey: no legal move (${r.error})`);
  return r.events;
}

const awake = (s: State, id: string): State => ({ ...s, asleep: s.asleep.filter((x) => x !== id), misses: { ...s.misses, [id]: 0 } });

export const okeyEngine: RefereeGame<State> = {
  id: 'okey',

  init(players, settings: Settings, ctx) {
    const cpus = Array.from({ length: 4 - players.length }, (_, i) => `cpu:${i + 1}`);
    // Two friends sit across from each other: partners in a game for pairs, rivals otherwise.
    const seats = players.length === 2 ? [players[0]!, cpus[0]!, players[1]!, cpus[1]!] : [...players, ...cpus];
    const config = makeConfig(settings.mode === 'e101' ? 'e101' : 'classic', {
      team: settings.sides === 'pairs', fold: settings.fold === 'on', assisted: settings.assist === 'on', hands: Number(settings.hands) || 3,
      strict: settings.penalty === 'extra', record: settings.record === 'on',
    });
    const game = newGame(config, ctx.rand, Math.floor(ctx.rand() * 4) as Seat);
    const bots = settings.bots === 'easy' || settings.bots === 'hard' ? settings.bots : 'medium';
    return step({ players: [...players], seats, game, bots, phase: 'play', clock: null, until: null, misses: {}, asleep: [], gone: [], ready: [], walkover: null, log: [], seq: 0 }, ctx, 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s = awake(old, actor);
    if (a.type === 'back') {
      if (!old.asleep.includes(actor)) throw new RuleError('wrong_phase');
      return step(s, ctx, 'PLAYER_BACK');
    }
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      if (s.players.every((p) => ready.includes(p) || auto(s, p))) return nextHand(s, ctx);
      return step({ ...s, ready }, ctx, 'READY');
    }
    if (a.type !== 'move') throw new RuleError('invalid_action');
    const move = parseAction(a.move);
    if (!move) throw new RuleError('invalid_action');
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    const game = copy(s.game);
    const r = applyAction(game, s.seats.indexOf(actor) as Seat, move);
    if (!r.ok) throw new RuleError(r.error);
    return step(after(s, game, r.events), ctx, 'MOVE');
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return nextHand(s, ctx);
    const seat = s.game.hand.turn;
    const id = s.seats[seat]!;
    const game = copy(s.game);
    if (auto(s, id)) return step(after(s, game, computer(game, levelOf(s, id), ctx.rand)), ctx, 'MOVE');
    // A person's minute is over: the rest of the turn is played for them.
    const events: PublicEvent[] = [];
    for (let i = 0; i < 40 && game.status === 'playing' && game.hand.turn === seat; i += 1) events.push(...computer(game, 'medium', ctx.rand));
    const missed = (s.misses[id] ?? 0) + 1;
    const n: State = { ...s, misses: { ...s.misses, [id]: missed }, asleep: missed >= MISSES ? [...s.asleep, id] : s.asleep };
    return step(after(n, game, events), ctx, 'TURN_TIMEOUT');
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const left = s.players.filter((p) => !gone.includes(p));
    const n: State = { ...s, gone, asleep: s.asleep.filter((x) => x !== actor) };
    // The last one of several has won, except when only computers were against them all along.
    const alone = left.length === 1 && s.players.some((p) => !sideOf(s, left[0]!).includes(p));
    if (left.length === 0 || alone) return step({ ...n, phase: 'done', walkover: left[0] ?? null }, ctx, 'PLAYER_OUT');
    return step(n, ctx, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const at = viewer ? s.seats.indexOf(viewer) : -1;
    const table = viewFor(s.game, (at < 0 ? 0 : at) as Seat);
    return {
      table: at < 0 ? { ...table, hand: [] } : table, seat: at < 0 ? null : (at as Seat), seats: s.seats, bots: s.bots, phase: s.phase, turnEndsAt: s.clock?.endsAt ?? null,
      asleep: s.asleep, gone: s.gone, ready: s.ready, log: s.log, openings: s.openings, winners: s.phase === 'done' ? winnersOf(s) : [],
    };
  },

  think: (_view, _me, level, rand) => thinkTime(level, rand),

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase === 'done' || v.seat === null || v.seats[v.table.turn] !== me) return null;
    return { type: 'move', move: botAction(v.table, level, rand) };
  },
};
