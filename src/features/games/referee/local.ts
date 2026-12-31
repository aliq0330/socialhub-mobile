import type { Participant, Person, ResultRow, RoomSnapshot } from '../engine/types.ts';

import { referee, type CommittedStep, type StoredMatch } from './core.ts';
import type { BotLevel, RefAction, RefereeGame, Settings } from './types.ts';

/**
 * A match against the computer, on the phone: the same engine and the same referee as online, the same snapshot for the game's view.
 * Its result never leaves the phone and earns nothing (RULES.md J.1).
 */
export interface LocalMatchInput {
  game: RefereeGame;
  me: Person;
  bots: readonly { person: Person; level: BotLevel }[];
  settings: Settings;
  /** false: no time limit on my moves (turn-based games only). */
  clock: boolean;
  rand: () => number;
  /** Multiplies the computer's thinking time. */
  pace?: number;
  /** Start of the match's own clock (ms). */
  now?: number;
}

export interface LocalMatch {
  snapshot(): RoomSnapshot;
  /** My move: null when accepted, otherwise the engine's error code. */
  act(action: RefAction): string | null;
  /** Lets `ms` pass: the clock, overdue phases and the computers' moves. True when something changed. */
  advance(ms: number): boolean;
  /** The match's clock (it stands still while the app is in the background). */
  now(): number;
}

const START = Date.UTC(2026, 0, 1);

export function createLocalMatch(input: LocalMatchInput): LocalMatch {
  const { game, me, bots, settings, clock, rand } = input;
  const people = [me, ...bots.map((b) => b.person)];
  const level = new Map(bots.map((b) => [b.person.id, b.level]));
  const ids = people.map((p) => p.id);
  /** A game of reflexes has its own clock (`kit/arena`): the referee only waits for its result, and believes the phone (nothing is earned). */
  const arena = game.arena === true;
  let now = input.now ?? START;
  const startedAt = now;
  let version = 1;
  let row: StoredMatch = { players: ids, active: [...ids], phase: 'setup', round: 0, deadline: now, state: { settings } };
  let last: CommittedStep | null = null;
  let endedAt: number | null = null;
  const waiting = new Map<string, number>();
  // "The match waits for me": asked at every picture, so the answer is kept until the match changes.
  let asked = 0;
  let answer = false;
  const mine = (): boolean => {
    if (arena) return true;
    if (clock || !last || last.done) return false;
    if (asked !== version) {
      asked = version;
      answer = row.active.includes(me.id) && game.bot?.(last?.state.views[me.id], me.id, 'hard', rand) != null;
    }
    return answer;
  };

  const run = (move: { actor: string; action: RefAction } | null): string | null => {
    // Without a clock an overdue turn of mine is simply still my turn.
    const out = referee(game, mine() ? { ...row, deadline: null } : row, move, { now, rand, patient: true, report: arena ? move?.action.result : undefined });
    if (out.step) {
      // Within a phase the others go on thinking: in games where everybody plays at once, one move must not set all of them back to the start.
      if (last?.phase !== out.step.phase || last.round !== out.step.round) waiting.clear();
      last = out.step;
      version += 1;
      row = { ...row, phase: last.phase, round: last.round, deadline: last.deadline, state: last.state };
      if (last.done && endedAt === null) endedAt = now;
    }
    return out.error;
  };
  run(null);

  const results = (): ResultRow[] => {
    if (!last?.done) return [];
    const score = (id: string) => last!.state.scores[id] ?? 0;
    const best = Math.max(...ids.map(score));
    const same = ids.filter((id) => score(id) === best).length;
    const side = last.state.winners;
    return ids
      .map((id) => ({
        userId: id, score: score(id), rank: 1 + ids.filter((x) => score(x) > score(id)).length,
        outcome: side ? (side.includes(id) ? ('win' as const) : ('loss' as const)) : score(id) === best ? (same > 1 ? ('draw' as const) : ('win' as const)) : ('loss' as const),
        durationSeconds: Math.round(((endedAt ?? now) - startedAt) / 1000), left: false,
      }))
      .sort((a, b) => a.rank - b.rank);
  };

  const participants: Participant[] = people.map((user) => ({ user, userId: user.id, role: 'player', isReady: true, online: true, joinedAt: new Date(startedAt).toISOString() }));

  return {
    now: () => now,
    act: (action) => run({ actor: me.id, action }),
    advance(ms) {
      now += ms;
      const before = version;
      if (last?.done) return false;
      if (row.deadline !== null && row.deadline <= now && !mine()) run(null);
      for (const { person, level: l } of bots) {
        if (last?.done) break;
        const due = waiting.get(person.id);
        if (due !== undefined && due > now) continue;
        const view = last!.state.views[person.id];
        const action = game.bot?.(view, person.id, l, rand) ?? null;
        if (!action) {
          // Look again a little later (a game without turns may change its mind).
          if (due !== undefined) waiting.set(person.id, now + 1000);
          continue;
        }
        if (due === undefined) {
          waiting.set(person.id, now + (game.think?.(view, person.id, l, rand) ?? 900 + rand() * 800) * (input.pace ?? 1));
          continue;
        }
        waiting.delete(person.id);
        run({ actor: person.id, action });
      }
      return version !== before;
    },
    snapshot() {
      const done = last?.done === true;
      const session = {
        id: 'local', status: done ? ('completed' as const) : ('in_progress' as const), phase: row.phase, round: row.round, version,
        deadline: row.deadline === null || mine() ? null : new Date(row.deadline).toISOString(),
        startedAt: new Date(startedAt).toISOString(), completedAt: endedAt === null ? null : new Date(endedAt).toISOString(),
        players: people, active: [...row.active], scores: { ...(last?.state.scores ?? {}) }, view: last?.state.views[me.id] ?? null,
      };
      return {
        serverNow: new Date(now).toISOString(),
        room: {
          id: 'local', gameId: game.id, name: '', visibility: 'private', status: done ? 'completed' : 'in_progress', host: me, hostId: me.id, minPlayers: ids.length, maxPlayers: ids.length,
          allowSpectators: false, settings, source: 'manual', stake: 0, players: ids.length, code: null, venueRoomId: null, createdAt: new Date(startedAt).toISOString(),
        },
        me: { role: 'player', status: 'joined', isReady: true }, participants, session, results: results(), lobby: { autoStartAt: null, raw: { levels: Object.fromEntries(level) } },
      };
    },
  };
}
