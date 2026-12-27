import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOND_LEVELS, bondOf, mapBondGain, mapTogetherMatch, mapTogetherSummary } from '../bond.ts';

describe('the bond of two friends', () => {
  it('begins every level exactly at its points', () => {
    BOND_LEVELS.forEach((level, i) => {
      assert.equal(bondOf(level.from).level, level.id);
      assert.equal(bondOf(level.from).share, i === BOND_LEVELS.length - 1 ? 1 : 0);
      if (i > 0) assert.equal(bondOf(level.from - 1).level, BOND_LEVELS[i - 1]!.id);
      if (i > 0) assert.ok(level.from > BOND_LEVELS[i - 1]!.from);
    });
  });
  it('says what is missing to the next level', () => {
    assert.deepEqual(bondOf(75), { level: 'companions', points: 75, next: 'close', left: 25, share: 0.5 });
    assert.deepEqual(bondOf(9000), { level: 'legend', points: 9000, next: null, left: 0, share: 1 });
    assert.equal(bondOf(-5).points, 0);
  });
  it('reads the answers of the server, and survives missing fields', () => {
    const s = mapTogetherSummary({ user: { id: 'u', username: 'melike' }, count: 6, ahead_me: 2, ahead_other: 4, points: 80, games: [{ game_id: 'chess', count: 6, ahead_me: 2, ahead_other: 4, together: 0 }] });
    assert.equal(s.points, 80);
    assert.deepEqual(s.games, [{ gameId: 'chess', count: 6, aheadMe: 2, aheadOther: 4, together: 0 }]);
    assert.equal(mapTogetherSummary({ count: 1, points: null }).points, null);
    assert.deepEqual(mapTogetherSummary(null).games, []);
    const m = mapTogetherMatch({ session_id: 's', game_id: 'chess', score: 3, their_score: 1, versus: 'me', points: 10 });
    assert.deepEqual([m.entry.sessionId, m.entry.score, m.theirScore, m.versus, m.points], ['s', 3, 1, 'me', 10]);
    assert.equal(mapTogetherMatch({ versus: 'something' }).versus, 'draw');
    assert.deepEqual(mapBondGain({ gained: 15, points: 100 }), { user: null, gained: 15, points: 100 });
  });
});
