import type { RefereeContext, Settings } from './types.ts';

/** What the table games for two share: who sleeps, how long a turn is, when somebody who never moves has lost. Pure. */
export const TURN_SECONDS = [20, 30, 45, 90] as const;
/** Turns in a row a player may let run out; the next one loses the match. */
export const SLEEPS = 3;

export const secondsOf = (settings: Settings, fallback = 30): number => (TURN_SECONDS as readonly number[]).includes(Number(settings.seconds)) ? Number(settings.seconds) : fallback;
export const oneOf = <T extends number | string>(v: unknown, list: readonly T[], fallback: T): T => list.find((x) => String(x) === String(v)) ?? fallback;
/** Who begins: by lot, so that neither the host nor the guest has the better seat. */
export const drawLots = (players: readonly string[], ctx: RefereeContext): [string, string] => (ctx.rand() < 0.5 ? [players[1]!, players[0]!] : [players[0]!, players[1]!]);
