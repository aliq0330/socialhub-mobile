import type { Talk } from '../../voice/public.ts';

/**
 * The contract of a "referee" game (docs/GAME-REFEREE.md): its rules are ONE pure TypeScript engine. The same code
 *  - judges online matches inside the `game-referee` Edge Function (the server is the only judge, RULES.md J.1/J.13),
 *  - runs matches against the computer on the phone (`local.ts`),
 *  - and is driven by the tests.
 * An engine never reads a clock or a random source by itself: both come in with the context.
 */
export interface RefereeContext {
  /** Server time, ms since the epoch. */
  now: number;
  /** Uniform random number in [0, 1). */
  rand(): number;
  /** What the arena server says about this match (games with `arena`), unchecked. */
  report?: unknown;
  /** A match against the computer on the phone: whoever sleeps keeps their place. */
  patient?: true;
}

export type Settings = Record<string, string | number | boolean>;

/** What an engine answers to everything that happens. */
export interface Step<S> {
  state: S;
  phase: string;
  /** When the current phase ends by itself (ms since the epoch); null = no clock. */
  deadline: number | null;
  round: number;
  /** Points by player id; they decide the ranking when the match is over. */
  scores: Record<string, number>;
  /** Games with sides: everybody of the side that won, named when the match is over. Without it the best score wins and an equal one is a draw. */
  winners?: readonly string[];
  /** Event name for the match log, `A-Z_`. */
  event: string;
  payload?: Record<string, unknown>;
  done?: boolean;
  /** After a timeout: whose turn it was that ran out. Whoever sleeps too often in a row is out of the match (`core.ts`). */
  slept?: string;
  /** Players for whom a computer is playing (their chair is kept for them). Whoever is still among them at the end has left. */
  absent?: readonly string[];
}

export type BotLevel = 'easy' | 'medium' | 'hard';

export interface RefAction {
  type: string;
  [key: string]: unknown;
}

export interface RefereeGame<S = unknown> {
  id: string;
  /** The match itself is played on the arena server (docs/ARENA.md); the referee starts it and books its result. */
  arena?: true;
  init(players: readonly string[], settings: Settings, ctx: RefereeContext): Step<S>;
  /** One intent of a player who is still in the match. Throws `RuleError` when it is not allowed. Never trusts a field it did not check. */
  act(state: S, actor: string, action: RefAction, ctx: RefereeContext): Step<S>;
  /** The phase's deadline passed. */
  timeout(state: S, ctx: RefereeContext): Step<S>;
  /** A player left for good; at least one is still there. */
  leave(state: S, actor: string, ctx: RefereeContext): Step<S>;
  /** What one viewer may see (null = a spectator). Hidden information must not be in it. */
  view(state: S, viewer: string | null): unknown;
  /** Who may talk to whom in the voice chat now (docs/VOICE.md); only in games whose manifest says `voice: 'judged'`. Without it everybody hears everybody. */
  talk?(state: S): Talk;
  /** How long the computer thinks before this move, ms (matches on the phone). Default: 0.9 to 1.7 s. */
  think?(view: unknown, me: string, level: BotLevel, rand: () => number): number;
  /** The computer's next move, from what that seat may see; null when it has nothing to do now. */
  bot?(view: unknown, me: string, level: BotLevel, rand: () => number): RefAction | null;
}

/** A refused move. The code is shown translated (`games.errors.*`). */
export class RuleError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

/** Checks an integer field of an untrusted action. */
export function int(v: unknown, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new RuleError('invalid_action');
  return v;
}

/** Fisher-Yates on a copy. */
export function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const x = a[i]!;
    a[i] = a[j]!;
    a[j] = x;
  }
  return a;
}

export const die = (rand: () => number): number => 1 + Math.floor(rand() * 6);

export const zeroScores = (players: readonly string[]): Record<string, number> => Object.fromEntries(players.map((p) => [p, 0]));
