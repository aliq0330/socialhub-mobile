import assert from 'node:assert/strict';
import { test } from 'node:test';

import { defaultSettings, GAME_MANIFESTS } from '../../engine/catalog.ts';
import { SERVER_GAMES } from '../../games/serverGames.ts';
import { RuleError, type Step } from '../types.ts';
import { seeded } from './support.ts';

/** `game_events.type` in the database: an event with another name makes the server refuse the move, in every match. */
const NAME = /^[A-Z_]{3,40}$/;

for (const g of SERVER_GAMES) {
  test(`${g.id}: every event of a match has a name the database takes`, () => {
    const m = GAME_MANIFESTS.find((x) => x.id === g.id)!;
    for (const idle of [false, true]) {
      const rand = seeded(idle ? 5 : 11);
      let now = 1_800_000_000_000;
      const players = Array.from({ length: Math.min(4, m.maxPlayers) }, (_, i) => `p${i}`);
      const seen = new Set<string>();
      const take = (s: Step<unknown>) => { seen.add(s.event); return s; };
      let at = take(g.init(players, defaultSettings(g.id), { now, rand }));
      for (let i = 0; i < 260 && !at.done; i += 1) {
        let moved = false;
        for (const p of idle || !g.bot ? [] : players) {
          const a = g.bot(g.view(at.state, p), p, 'medium', rand);
          if (!a) continue;
          try { at = take(g.act(at.state, p, a, { now, rand })); moved = true; } catch (e) { if (!(e instanceof RuleError)) throw e; }
          if (at.done) break;
        }
        if (moved) { now += 700; continue; }
        if (at.deadline === null) break;
        now = Math.max(now, at.deadline) + 1;
        at = take(g.timeout(at.state, { now, rand }));
      }
      if (!at.done) take(g.leave(at.state, players[0]!, { now, rand }));
      assert.deepEqual([...seen].filter((e) => !NAME.test(e)), []);
    }
  });
}
