import { RuleError } from '../../referee/types.ts';
import type { RefereeContext, RefereeGame, Settings, Step } from '../../referee/types.ts';

import type { ArenaResult } from './types.ts';

/** The match as the platform sees it: started, and one day over with what the arena server says. The phones only ask to look. */
export interface ArenaMatchState { players: string[]; begun: number; result: ArenaResult | null; how: 'played' | 'walkover' | 'left' | 'lost' | null; tries: number }
export type ArenaView = ArenaMatchState;

/** Time to wake the server and to meet, besides the match itself. */
const SPARE_MS = 150_000;
const AGAIN_MS = 30_000;

/** Reads what the arena (or, on the phone against the computer, the local match) reports. Never trusts a field it did not check. */
export function readResult(raw: unknown): ArenaResult | null {
  const r = raw as Partial<ArenaResult> | null | undefined;
  if (!r || r.over !== true || !Array.isArray(r.score) || r.score.length !== 2 || !r.score.every((x) => Number.isInteger(x) && x >= 0 && x <= 99)) return null;
  if (r.won !== 0 && r.won !== 1 && r.won !== -1) return null;
  const stats: Record<string, [number, number]> = {};
  for (const [k, v] of Object.entries(r.stats ?? {}).slice(0, 8)) if (/^[a-z]{2,12}$/.test(k) && Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) stats[k] = [Number(v[0]), Number(v[1])];
  return { over: true, score: [r.score[0]!, r.score[1]!], won: r.won, how: r.how === 'walkover' ? 'walkover' : 'played', stats };
}

export function arenaReferee(id: string, seconds: (settings: Settings) => number): RefereeGame<ArenaMatchState> {
  const finish = (s: ArenaMatchState, result: ArenaResult | null, how: ArenaMatchState['how']): Step<ArenaMatchState> => {
    const [a, b] = result?.score ?? [0, 0];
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
