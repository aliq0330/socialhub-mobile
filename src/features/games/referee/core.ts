import { RuleError } from './types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from './types.ts';

/** A match as the database stores it (`game_sessions`), handed over by `referee_open`. */
export interface StoredMatch {
  players: string[];
  /** Players still in the room. */
  active: string[];
  phase: string;
  round: number;
  /** ms since the epoch. */
  deadline: number | null;
  state: { settings?: Settings; engine?: unknown; gone?: string[]; scores?: Record<string, number> };
}

/** What `referee_commit` writes. `views` holds one ready, redacted view per player and `_` for spectators. */
export interface CommittedStep {
  state: { settings: Settings; engine: unknown; gone: string[]; scores: Record<string, number>; winners?: string[]; views: Record<string, unknown> };
  phase: string;
  round: number;
  /** ms since the epoch. */
  deadline: number | null;
  done: boolean;
  event: string;
  payload: Record<string, unknown>;
}

export interface RefereeOutcome {
  /** Null when nothing changed (nothing was due and no move was made). */
  step: CommittedStep | null;
  /** The refused move's code; the overdue steps before it (if any) still count. */
  error: string | null;
}

/** Longest chain of overdue phases run in one call. */
const MAX_OVERDUE = 60;

/**
 * One turn of the referee: start the match if it has not started, take out players who left, run every phase whose time is up, then the
 * move. Pure: the caller (Edge Function, local match, test) stores the result.
 */
export function referee(game: RefereeGame, match: StoredMatch, move: { actor: string; action: RefAction } | null, ctx: RefereeContext): RefereeOutcome {
  const settings = match.state.settings ?? {};
  const gone = [...(match.state.gone ?? [])];
  let step: Step<unknown> | null = null;
  let changed = false;
  const take = (s: Step<unknown>) => {
    step = s;
    changed = true;
  };
  if (match.state.engine === undefined) take(game.init(match.players, settings, ctx));
  else step = { state: match.state.engine, phase: match.phase, deadline: match.deadline, round: match.round, scores: match.state.scores ?? {}, event: 'STATE_CHANGED' };

  const current = (): Step<unknown> => step as unknown as Step<unknown>;
  for (const p of match.players) {
    if (current().done) break;
    if (match.active.includes(p) || gone.includes(p)) continue;
    gone.push(p);
    take(game.leave(current().state, p, ctx));
  }
  for (let i = 0; i < MAX_OVERDUE && !current().done; i += 1) {
    const d = current().deadline;
    if (d === null || d > ctx.now) break;
    take(game.timeout(current().state, ctx));
  }

  let error: string | null = null;
  if (move) {
    if (current().done) error = 'not_in_progress';
    else if (!match.players.includes(move.actor) || gone.includes(move.actor)) error = 'not_a_player';
    else {
      try {
        take(game.act(current().state, move.actor, move.action, ctx));
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
        error = e.code;
      }
    }
  }
  if (!changed) return { step: null, error };
  const s = current();
  const views: Record<string, unknown> = { _: game.view(s.state, null) };
  for (const p of match.players) views[p] = game.view(s.state, p);
  return {
    step: {
      state: { settings, engine: s.state, gone, scores: s.scores, ...(s.done && s.winners?.length ? { winners: [...s.winners] } : {}), views },
      phase: s.phase, round: s.round, deadline: s.done ? null : s.deadline, done: s.done === true, event: s.event, payload: s.payload ?? {},
    },
    error,
  };
}
