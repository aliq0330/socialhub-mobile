import { SLEEPS } from './duel.ts';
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
  state: { settings?: Settings; engine?: unknown; gone?: string[]; scores?: Record<string, number>; /** Turns in a row that ran out, by player. */ sleeps?: Record<string, number>; absent?: string[] };
}

/** What `referee_commit` writes. `views` holds one ready, redacted view per player and `_` for spectators. */
export interface CommittedStep {
  state: { settings: Settings; engine: unknown; gone: string[]; scores: Record<string, number>; winners?: string[]; sleeps?: Record<string, number>; /** At the end: not there any more, a computer played for them. The database counts them as having left. */ absent?: string[]; views: Record<string, unknown> };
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
  const sleeps: Record<string, number> = { ...match.state.sleeps };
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
    // Whoever lets turn after turn run out, while somebody else is awake (or misses far fewer), does not win by the computer's moves: they are out, like whoever leaves.
    const who = current().slept;
    if (!who || current().done) continue;
    sleeps[who] = (sleeps[who] ?? 0) + 1;
    if (ctx.patient || sleeps[who]! <= SLEEPS || gone.includes(who) || !match.players.some((p) => p !== who && match.active.includes(p) && !gone.includes(p) && (sleeps[p] ?? 0) + 1 < sleeps[who]!)) continue;
    gone.push(who);
    take(game.leave(current().state, who, ctx));
  }

  let error: string | null = null;
  if (move) {
    if (current().done) error = 'not_in_progress';
    else if (!match.players.includes(move.actor) || gone.includes(move.actor)) error = match.active.includes(move.actor) && (sleeps[move.actor] ?? 0) > SLEEPS ? 'slept_out' : 'not_a_player';
    else {
      try {
        take(game.act(current().state, move.actor, move.action, ctx));
        delete sleeps[move.actor];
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
      state: { settings, engine: s.state, gone, scores: s.scores, ...(s.done && s.winners ? { winners: [...s.winners] } : {}), ...(Object.keys(sleeps).length > 0 ? { sleeps } : {}), ...(s.done && s.absent?.length ? { absent: [...s.absent] } : {}), views },
      phase: s.phase, round: s.round, deadline: s.done ? null : s.deadline, done: s.done === true, event: s.event, payload: s.payload ?? {},
    },
    error,
  };
}
