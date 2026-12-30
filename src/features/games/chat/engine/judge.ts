import { referee, type CommittedStep, type RefereeOutcome, type StoredMatch } from '../../referee/core.ts';
import type { RefAction, RefereeContext, RefereeGame } from '../../referee/types.ts';

import type { ChatGameKind } from './kinds.ts';

/** A repeatable random source from a text (xmur3 + mulberry32): the same seed gives everybody the same hole and the same spot. */
export function seededBy(text: string): () => number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  let a = (h ^ (h >>> 16)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whose move a duel waits for, read from the picture everybody may see. */
export function waitingFor(step: CommittedStep | null, players: readonly string[]): string[] {
  if (!step || step.done) return [];
  const v = step.state.views._ as { turn?: unknown; current?: unknown; pos?: { turn?: unknown }; white?: unknown; black?: unknown; seas?: Record<string, { ready?: boolean }> } | null;
  // Battleship: first both set their ships, in any order.
  const unready = v?.seas ? players.filter((p) => v.seas![p]?.ready === false) : [];
  if (unready.length > 0) return unready;
  // The board games name the side, Kelime Zinciri calls the turn `current`.
  const turn = v?.pos?.turn ?? v?.turn ?? v?.current;
  const who = turn === 'w' ? v?.white : turn === 'b' ? v?.black : turn;
  return typeof who === 'string' && players.includes(who) ? [who] : [...players];
}

export interface ChatMatch { kind: ChatGameKind; seed: string; /** Who shall begin a duel. */ want: string | null; match: StoredMatch }
export interface ChatOutcome extends RefereeOutcome { waiting: string[] }

const DEALS = 60;

/**
 * The same referee as in the rooms, for a game in a chat. A solo round is a match of one player whose chance comes from the seed. A duel has no
 * clock (the table counts days), and the one who shall begin does: it is dealt again until the lot falls on them.
 */
export function chatReferee(game: RefereeGame, m: ChatMatch, move: { actor: string; action: RefAction } | null, ctx: RefereeContext): ChatOutcome {
  if (m.kind === 'solo') return { ...referee(game, m.match, move, { now: ctx.now, rand: seededBy(m.seed) }), waiting: [] };
  const row: StoredMatch = { ...m.match, deadline: null };
  if (row.state.engine !== undefined || move) {
    const out = referee(game, row, move, ctx);
    return { ...out, waiting: waitingFor(out.step, row.players) };
  }
  let out = referee(game, row, null, ctx);
  for (let i = 0; i < DEALS; i += 1) {
    const first = waitingFor(out.step, row.players);
    if (!m.want || first.length !== 1 || first[0] === m.want) break;
    out = referee(game, row, null, ctx);
  }
  return { ...out, waiting: waitingFor(out.step, row.players) };
}
