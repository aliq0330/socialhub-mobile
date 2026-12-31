import { RuleError } from '../../referee/types.ts';
import type { RefereeContext, RefereeGame, Settings, Step } from '../../referee/types.ts';

import type { ArenaResult } from './types.ts';

/** The match as the platform sees it: started, and one day over with what the arena server says. The phones only ask to look. */
export interface ArenaMatchState { players: string[]; begun: number; result: ArenaResult | null; how: 'played' | 'walkover' | 'left' | 'lost' | null; tries: number; /** More than two seats: who left, and when to look at the latest. */ gone?: string[]; until?: number }
export type ArenaView = ArenaMatchState;

/** Time to wake the server and to meet, besides the match itself. */
const SPARE_MS = 150_000;
const AGAIN_MS = 30_000;

/** Reads what the arena (or, on the phone against the computer, the local match) reports. Never trusts a field it did not check. */
export function readResult(raw: unknown, most = 2, points = 999): ArenaResult | null {
  const r = raw as Partial<ArenaResult> | null | undefined;
  if (!r || r.over !== true || !Array.isArray(r.score) || r.score.length < 2 || r.score.length > most || !r.score.every((x) => Number.isInteger(x) && x >= 0 && x <= points)) return null;
  const seats = r.score.length;
  if (!Number.isInteger(r.won) || r.won! < -1 || r.won! >= seats) return null;
  const stats: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(r.stats ?? {}).slice(0, 12)) if (/^[a-z]{2,12}$/.test(k) && Array.isArray(v) && v.length === seats && v.every((x) => typeof x === 'number' && Number.isFinite(x))) stats[k] = v.map(Number);
  const side = Array.isArray(r.side) && r.side.length < seats && r.side.every((x) => Number.isInteger(x) && x >= 0 && x < seats) ? { side: [...new Set(r.side)] } : {};
  const sides = Array.isArray(r.sides) && r.sides.length === seats && r.sides.every((x) => Number.isInteger(x) && x >= -1 && x < 16) ? { sides: [...r.sides] } : {};
  const idle = Array.isArray(r.idle) ? [...new Set(r.idle)].filter((x) => Number.isInteger(x) && x >= 0 && x < seats) : [];
  return { over: true, score: [...r.score], won: r.won!, how: r.how === 'walkover' ? 'walkover' : 'played', stats, ...side, ...sides, ...(idle.length > 0 ? { idle } : {}) };
}

export function arenaReferee(id: string, seconds: (settings: Settings) => number): RefereeGame<ArenaMatchState> {
  const finish = (s: ArenaMatchState, result: ArenaResult | null, how: ArenaMatchState['how']): Step<ArenaMatchState> => {
    const [a = 0, b = 0] = result?.score ?? [];
    return { state: { ...s, result, how }, phase: 'done', round: 1, scores: { [s.players[0]!]: a, [s.players[1]!]: b }, event: 'MATCH_OVER', deadline: null, done: true };
  };
  return {
    id,
    arena: true,
    init(players, settings, ctx: RefereeContext) {
      const s: ArenaMatchState = { players: [...players], begun: ctx.now, result: null, how: null, tries: 0 };
      return { state: s, phase: 'play', round: 1, scores: Object.fromEntries(players.map((p) => [p, 0])), event: 'KICK_OFF', deadline: ctx.now + seconds(settings) * 1000 + SPARE_MS };
    },
    act(s, _actor, a, ctx) {
      if (a.type !== 'report') throw new RuleError('invalid_action');
      const r = readResult(ctx.report);
      if (!r) throw new RuleError('wrong_phase');
      return finish(s, r, r.how);
    },
    timeout(s, ctx) {
      const r = readResult(ctx.report);
      if (r) return finish(s, r, r.how);
      // Still playing, or the server does not answer: look again a few times, then nobody wins.
      if (s.tries < 6) return { state: { ...s, tries: s.tries + 1 }, phase: 'play', round: 1, scores: Object.fromEntries(s.players.map((p) => [p, 0])), event: 'WAITING', deadline: ctx.now + AGAIN_MS };
      return finish(s, null, 'lost');
    },
    leave(s, actor, ctx) {
      // They went after the last whistle: what was played counts.
      const r = readResult(ctx.report);
      if (r) return finish(s, r, r.how);
      const n = s.players.indexOf(actor) === 0 ? 1 : 0;
      return finish(s, { over: true, score: n === 0 ? [1, 0] : [0, 1], won: n, how: 'walkover', stats: {} }, 'left');
    },
    view: (s) => s,
    bot: () => null,
  };
}

/**
 * A match for more than two (`kit/arena/party.ts`): people sit in the first seats, the computer in the rest. Nobody plays for
 * who leaves: they are out and rank last. The arena says when a side has no people any more; the match only stops here when nobody is left at all.
 */
export function partyReferee(id: string, seconds: (settings: Settings) => number, most = 8): RefereeGame<ArenaMatchState> {
  const read = (ctx: RefereeContext, s: ArenaMatchState): ArenaResult | null => { const r = readResult(ctx.report, most, 99_999); return r && r.score.length >= s.players.length ? r : null; };
  const zero = (s: ArenaMatchState) => Object.fromEntries(s.players.map((p) => [p, 0]));
  /** Left, or left the playing to the computer: no points, no share in a win. */
  const absent = (s: ArenaMatchState, r: ArenaResult | null, i: number): boolean => Boolean(s.gone?.includes(s.players[i]!) || r?.idle?.includes(i));
  // Sides that drew: everybody who stayed gets the same score, otherwise the platform would name the best of them as the winner.
  const drawn = (s: ArenaMatchState, r: ArenaResult | null): number | null => (r?.side?.length === 0 ? Math.max(1, ...s.players.map((_, i) => (absent(s, r, i) ? 0 : r.score[i]!))) : null);
  // A match in which nobody was there is nobody's: no reward for it either (`_game_award`).
  const finish = (s: ArenaMatchState, said: ArenaResult | null, why: ArenaMatchState['how']): Step<ArenaMatchState> => (said && s.players.every((_, i) => absent(s, said, i)) ? close(s, null, 'lost') : close(s, said, why));
  const close = (s: ArenaMatchState, result: ArenaResult | null, how: ArenaMatchState['how']): Step<ArenaMatchState> => ({
    // Who stayed to the end has at least one point: somebody who left has none and ranks behind them.
    state: { ...s, result, how }, phase: 'done', round: 1, scores: Object.fromEntries(s.players.map((p, i) => [p, result && !absent(s, result, i) ? drawn(s, result) ?? Math.max(1, result.score[i]!) : 0])), event: 'MATCH_OVER', deadline: null, done: true,
    // sides win together; who left early wins with nobody
    ...(result?.side?.length ? { winners: s.players.filter((p, i) => result.side!.includes(i) && !absent(s, result, i)) } : {}),
  });
  const going = (s: ArenaMatchState, event: string, deadline: number | null): Step<ArenaMatchState> => ({ state: s, phase: 'play', round: 1, scores: zero(s), event, deadline });
  return {
    id,
    arena: true,
    init(players, settings, ctx: RefereeContext) {
      const until = ctx.now + seconds(settings) * 1000 + SPARE_MS;
      return going({ players: [...players], begun: ctx.now, result: null, how: null, tries: 0, gone: [], until }, 'KICK_OFF', until);
    },
    act(s, _actor, a, ctx) {
      if (a.type !== 'report') throw new RuleError('invalid_action');
      const r = read(ctx, s);
      if (!r) throw new RuleError('wrong_phase');
      return finish(s, r, r.how);
    },
    timeout(s, ctx) {
      const r = read(ctx, s);
      if (r) return finish(s, r, r.how);
      if (s.tries < 6) return going({ ...s, tries: s.tries + 1 }, 'WAITING', ctx.now + AGAIN_MS);
      return finish(s, null, 'lost');
    },
    leave(s, actor, ctx) {
      const r = read(ctx, s);
      if (r) return finish(s, r, r.how);
      const gone = [...(s.gone ?? []), actor];
      const rest = s.players.filter((p) => !gone.includes(p));
      if (rest.length === 0) return finish({ ...s, gone }, null, 'lost');
      return going({ ...s, gone }, 'LEFT', s.until ?? ctx.now + AGAIN_MS);
    },
    view: (s) => s,
    bot: () => null,
  };
}
