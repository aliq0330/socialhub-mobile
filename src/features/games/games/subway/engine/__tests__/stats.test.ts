import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addRun, EMPTY_STATS, parseStats, winRate } from '../stats.ts';
import type { RunResult } from '../session.ts';

const run = (over: Partial<RunResult>): RunResult => ({ practice: false, time: 80, won: true, reason: undefined, margin: 1, ...over });

describe('subway run counters', () => {
  it('counts a finished run as a run and a win', () => {
    assert.deepEqual(addRun(EMPTY_STATS, run({})), { runs: 1, wins: 1 });
  });

  it('counts a lost run as a run only', () => {
    assert.deepEqual(addRun(EMPTY_STATS, run({ won: false })), { runs: 1, wins: 0 });
    assert.deepEqual(addRun(EMPTY_STATS, run({ won: false, reason: 'fell' as RunResult['reason'] })), { runs: 1, wins: 0 });
  });

  it('never counts practice', () => {
    const s = { runs: 3, wins: 1 };
    assert.equal(addRun(s, run({ practice: true })), s);
  });

  it('turns damaged storage into valid counters', () => {
    assert.deepEqual(parseStats(null), EMPTY_STATS);
    assert.deepEqual(parseStats('nope'), EMPTY_STATS);
    assert.deepEqual(parseStats('{"runs":-1,"wins":4}'), EMPTY_STATS);
    assert.deepEqual(parseStats('{"runs":2,"wins":9}'), { runs: 2, wins: 2 }, 'wins never exceed runs');
    assert.deepEqual(parseStats('{"runs":14,"wins":10}'), { runs: 14, wins: 10 });
  });

  it('has no win rate before the first run', () => {
    assert.equal(winRate(EMPTY_STATS), null);
    assert.equal(winRate({ runs: 4, wins: 3 }), 0.75);
  });
});
