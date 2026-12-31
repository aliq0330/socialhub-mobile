import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Person } from '../../engine/types.ts';
import { GAME_DEFINITIONS } from '../../games/definitions.ts';
import { SERVER_GAMES } from '../../games/serverGames.ts';
import { createLocalMatch } from '../local.ts';
import { seeded } from './support.ts';

const person = (id: string): Person => ({ id, username: id, displayName: null, avatarUrl: null });
const ME = person('me');

describe('matches against the computer', () => {
  // Games of reflexes run on the arena's own clock: kit/arena/__tests__.
  for (const game of SERVER_GAMES.filter((g) => !g.arena)) {
    const m = GAME_DEFINITIONS.find((d) => d.manifest.id === game.id)!.manifest;
    it(`${game.id}: runs from the first to the last move and ranks everyone`, () => {
      for (const count of new Set([m.minPlayers, m.maxPlayers])) {
        const rand = seeded(count);
        const match = createLocalMatch({ game, me: ME, bots: Array.from({ length: count - 1 }, (_, i) => ({ person: person(`b${i}`), level: 'medium' })), settings: {}, clock: true, rand });
        for (let i = 0; i < 60000 && match.snapshot().room.status === 'in_progress'; i += 1) {
          match.advance(250);
          const a = i % 6 === 0 ? game.bot!(match.snapshot().session!.view, 'me', 'medium', rand) : null;
          // Where everybody plays at once I may be too early: my last ball still rolls. In Blöf the others may call first (GUARD_MS).
          if (a) { const code = match.act(a); assert.ok(code === null || (!m.turnBased && code === 'too_fast') || (game.id === 'bluff' && code === 'too_early') || code === 'stop_soon' || code === 'guess_slow', String(code)); }
        }
        const s = match.snapshot();
        assert.equal(s.room.status, 'completed');
        assert.equal(s.results.length, count);
        assert.equal(s.results[0]!.rank, 1);
        assert.ok(s.results[0]!.durationSeconds > 0);
      }
    });

    it(`${game.id}: goes on by itself when I do nothing, and thinks at a human pace`, () => {
      const rand = seeded(5);
      const match = createLocalMatch({ game, me: ME, bots: Array.from({ length: Math.max(1, m.minPlayers - 1) }, (_, i) => ({ person: person(`b${i}`), level: 'easy' })), settings: {}, clock: true, rand });
      const v = match.snapshot().session!.version;
      match.advance(100);
      assert.equal(match.snapshot().session!.version, v, 'no move within a tenth of a second');
      for (let i = 0; i < 60000 && match.snapshot().room.status === 'in_progress'; i += 1) match.advance(500);
      assert.equal(match.snapshot().room.status, 'completed');
    });

    if (m.turnBased) {
      it(`${game.id}: without a clock my turn never runs out`, () => {
        const match = createLocalMatch({ game, me: ME, bots: [{ person: person('b'), level: 'easy' }], settings: {}, clock: false, rand: seeded(1) });
        for (let i = 0; i < 4000; i += 1) match.advance(500);
        const s = match.snapshot();
        assert.equal(s.room.status, 'in_progress');
        assert.equal(s.session!.deadline, null);
      });
    }
  }
});
