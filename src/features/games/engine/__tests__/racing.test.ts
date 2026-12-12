import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapRacingSubmit, racingSettings, racingStandings, racingView } from '../racing.ts';

describe('racing room view', () => {
  it('maps the server view (_racing_view) and survives junk', () => {
    const v = racingView({
      start_at: '2026-12-12T10:00:00Z', cut_ms: 61000, limit_ms: 600000,
      settings: { track: 'mountain_pass', laps: 5, mode: 'drift', nitro: false },
      runs: [
        { user_id: 'a', slot: 0, status: 'finished', time_ms: 91000, best_lap_ms: 30000, drift_score: 1200, vehicle_id: 'aurora_gt', place: 1 },
        { user_id: 'b', slot: 1, status: 'weird', time_ms: 'x' },
        { slot: 2 },
      ],
    });
    assert.equal(v.startAt, '2026-12-12T10:00:00Z');
    assert.equal(v.cutMs, 61000);
    assert.deepEqual(v.settings, { track: 'mountain_pass', laps: 5, mode: 'drift', nitro: false });
    assert.equal(v.runs.length, 2, 'a run without a user is dropped');
    assert.equal(v.runs[0]!.driftScore, 1200);
    assert.equal(v.runs[1]!.status, 'racing');
    assert.equal(v.runs[1]!.timeMs, null);
    const empty = racingView(null);
    assert.equal(empty.startAt, null);
    assert.deepEqual(empty.settings, { track: 'city_night', laps: 3, mode: 'classic', nitro: true });
    assert.deepEqual(racingSettings({ track: 'moon', laps: 4, mode: 'x' }), { track: 'city_night', laps: 3, mode: 'classic', nitro: true });
  });

  it('orders finishers by place (time, or drift points in drift mode), then the others', () => {
    const run = (userId: string, status: 'racing' | 'finished' | 'dnf' | 'left', timeMs: number | null, driftScore: number | null, slot: number) =>
      ({ userId, slot, status, timeMs, bestLapMs: null, driftScore, vehicleId: null, place: null });
    const runs = [run('left', 'left', null, null, 0), run('slow', 'finished', 90000, 900, 1), run('fast', 'finished', 80000, 100, 2), run('driving', 'racing', null, null, 3), run('dnf', 'dnf', null, null, 4)];
    assert.deepEqual(racingStandings(runs, 'classic').map((r) => r.userId), ['fast', 'slow', 'driving', 'dnf', 'left']);
    assert.deepEqual(racingStandings(runs, 'drift').map((r) => r.userId), ['slow', 'fast', 'driving', 'dnf', 'left']);
    const placed = runs.map((r) => (r.userId === 'slow' ? { ...r, place: 1 } : r.userId === 'fast' ? { ...r, place: 2 } : r));
    assert.deepEqual(racingStandings(placed, 'classic').slice(0, 2).map((r) => r.userId), ['slow', 'fast'], "the server's place wins");
  });

  it('maps the verifier answer', () => {
    assert.deepEqual(mapRacingSubmit({ ok: true, time_ms: 61234, best_lap_ms: 20000, drift_score: 55 }), { timeMs: 61234, bestLapMs: 20000, driftScore: 55 });
    assert.deepEqual(mapRacingSubmit(null), { timeMs: 0, bestLapMs: null, driftScore: 0 });
  });
});
