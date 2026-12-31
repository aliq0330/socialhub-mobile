import { referee, type CommittedStep, type StoredMatch } from '../core.ts';
import type { BotLevel, RefAction, RefereeGame, Settings } from '../types.ts';

/** A repeatable random source (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A match driven like the server drives it: every state goes through JSON, as it does in the database. */
export function makeMatch(game: RefereeGame, players: string[], settings: Settings = {}, seed = 1) {
  const rand = seeded(seed);
  let now = 1_800_000_000_000;
  let row: StoredMatch = { players, active: [...players], phase: 'setup', round: 0, deadline: now, state: { settings } };
  let last: CommittedStep | null = null;
  const run = (move: { actor: string; action: RefAction } | null): string | null => {
    const out = referee(game, row, move, { now, rand });
    if (out.step) {
      last = JSON.parse(JSON.stringify(out.step)) as CommittedStep;
      row = { ...row, phase: last.phase, round: last.round, deadline: last.deadline, state: last.state };
    }
    return out.error;
  };
  run(null);
  return {
    rand,
    act: (actor: string, action: RefAction) => run({ actor, action }),
    tick: () => run(null),
    /** Lets the running phase's time run out. */
    expire: () => { if (row.deadline !== null) now = Math.max(now, row.deadline) + 1; return run(null); },
    wait: (ms: number) => { now += ms; },
    leave: (p: string) => { row = { ...row, active: row.active.filter((x) => x !== p) }; return run(null); },
    view: <V>(p: string | null) => (last!.state.views[p ?? '_'] as V),
    engine: <S>() => row.state.engine as S,
    /** Replaces the engine state (to set up a position). */
    put: (engine: unknown) => { row = { ...row, state: { ...row.state, engine } }; },
    get last() { return last!; },
    get done() { return last!.done; },
    get now() { return now; },
    get gone() { return row.state.gone ?? []; },
  };
}

/** Lets computers play a whole match; returns the number of moves. Every move must be legal. */
export function playOut(game: RefereeGame, m: ReturnType<typeof makeMatch>, players: string[], levels: BotLevel[], max = 5000): number {
  let moves = 0;
  while (!m.done) {
    if (moves > max) throw new Error(`${game.id}: no end after ${max} moves`);
    let moved = false;
    for (let i = 0; i < players.length && !m.done; i += 1) {
      const a = game.bot!(m.view(players[i]!), players[i]!, levels[i % levels.length]!, m.rand);
      if (!a) continue;
      const err = m.act(players[i]!, a);
      // Too soon for a "stop" or the next guess: time passes, as it does for the computer on the server.
      if (err === 'stop_soon' || err === 'guess_slow') { m.wait(1500); if (m.last.deadline !== null && m.last.deadline <= m.now) m.tick(); moved = true; moves += 1; continue; }
      if (err) throw new Error(`${game.id}: the computer's ${JSON.stringify(a)} was refused: ${err}`);
      moved = true;
      moves += 1;
    }
    if (!moved) m.expire();
  }
  return moves;
}
