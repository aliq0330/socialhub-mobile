import type { BotLevel, RefereeGame, Settings, Step } from './types.ts';

/** Repeatable random numbers for the tests. */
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

/** Plays a whole match of computers against the engine (tests only). `each` sees every step. */
export function playOut<S>(game: RefereeGame<S>, players: readonly string[], settings: Settings, seed: number, o: { levels?: readonly BotLevel[]; each?: (s: Step<S>) => void; most?: number } = {}): { last: Step<S>; steps: number; slowest: number } {
  const rand = seeded(seed);
  let now = 1_000_000;
  let s = game.init(players, settings, { now, rand });
  let steps = 0;
  let slowest = 0;
  while (!s.done) {
    steps += 1;
    if (steps > (o.most ?? 4000)) throw new Error(`no end after ${steps} steps`);
    o.each?.(s);
    now += 1500;
    let moved = false;
    for (const [i, p] of players.entries()) {
      const t0 = performance.now();
      const a = game.bot!(game.view(s.state, p), p, o.levels?.[i] ?? 'medium', rand);
      slowest = Math.max(slowest, performance.now() - t0);
      if (!a) continue;
      s = game.act(s.state, p, a, { now, rand });
      moved = true;
      break;
    }
    if (!moved) { now = Math.max(now, s.deadline ?? now); s = game.timeout(s.state, { now, rand }); }
  }
  o.each?.(s);
  return { last: s, steps, slowest };
}
