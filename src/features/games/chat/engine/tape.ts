import { referee, type CommittedStep, type StoredMatch } from '../../referee/core.ts';
import type { RefAction, RefereeGame, Settings } from '../../referee/types.ts';

import { seededBy } from './judge.ts';

/** A finished round of a solo game: the seed and the moves with their moments (ms after the start). */
export interface Tape { gameId: string; seed: string; settings: Settings; moves: readonly { t: number; action: RefAction }[] }

export interface Replay {
  /** The step at this moment; `last` when nothing more comes. */
  at(ms: number): CommittedStep;
  readonly length: number;
  now(): number;
  /** When the next move comes (ms), null after the last one. */
  next(): number | null;
}

/** After a move the ball may roll this long; then the time in which the other one was thinking is left out, up to a moment before the next move. */
export const ROLL_MS = 7000;
export const LEAD_MS = 1500;
/** Where the watching clock goes on: `since` = moment of the last move. */
export const skipTo = (ms: number, since: number, next: number | null): number => (next !== null && ms > since + ROLL_MS && next - LEAD_MS > ms ? next - LEAD_MS : ms);

export const REPLAY_START = Date.UTC(2026, 0, 1);

/**
 * Plays a round again on the phone, with the same engine and the same chance: the result is the one the server judged.
 * The engines count from the moment of the first deal, so the whole round is moved to `REPLAY_START`.
 */
export function createReplay(game: RefereeGame, player: string, tape: Tape): Replay {
  const rand = () => seededBy(tape.seed);
  let now = REPLAY_START;
  let row: StoredMatch = { players: [player], active: [player], phase: 'start', round: 0, deadline: null, state: { settings: tape.settings } };
  let last: CommittedStep | null = null;
  let next = 0;
  const run = (move: { actor: string; action: RefAction } | null) => {
    const out = referee(game, row, move, { now, rand: rand() });
    if (!out.step) return;
    last = out.step;
    row = { ...row, phase: last.phase, round: last.round, deadline: last.deadline, state: last.state };
  };
  run(null);
  return {
    length: tape.moves.at(-1)?.t ?? 0,
    now: () => now,
    next: () => tape.moves[next]?.t ?? null,
    at(ms) {
      for (; next < tape.moves.length && tape.moves[next]!.t <= ms && !last!.done; next += 1) {
        now = REPLAY_START + tape.moves[next]!.t;
        run({ actor: player, action: tape.moves[next]!.action });
      }
      now = Math.max(now, REPLAY_START + ms);
      if (!last!.done && row.deadline !== null && row.deadline <= now) run(null);
      return last!;
    },
  };
}
