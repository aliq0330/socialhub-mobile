import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapSnapshot } from '../../../engine/mappers.ts';
import { mapRacingBoard, mapRacingHistory, mapRacingSubmit, racingBoardKey, racingCars, racingReward, racingSettings, racingStandings, racingView } from '../room.ts';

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

describe('racing leaderboards and history (phase 3)', () => {
  it('maps crossed_ms in the room view (null from an older server)', () => {
    const v = racingView({ runs: [{ user_id: 'a', slot: 0, status: 'racing', crossed_ms: 64000 }, { user_id: 'b', slot: 1, status: 'racing' }] });
    assert.equal(v.runs[0]!.crossedMs, 64000);
    assert.equal(v.runs[1]!.crossedMs, null);
  });

  it('board key: unknown values fall back, laps from a route string', () => {
    assert.deepEqual(racingBoardKey({ track: 'coastal_highway', laps: '5', mode: 'drift' }), { track: 'coastal_highway', laps: 5, mode: 'drift' });
    assert.deepEqual(racingBoardKey({ track: 'moon', laps: '4', mode: 'x' }), { track: 'city_night', laps: 3, mode: 'classic' });
    assert.deepEqual(racingBoardKey({}), { track: 'city_night', laps: 3, mode: 'classic' });
  });

  it('maps racing_leaderboard with my own row', () => {
    const b = mapRacingBoard({
      track: 'mountain_pass', laps: 1, mode: 'nitro', period: 'year', since: '2025-12-31T21:00:00Z', total: 7,
      entries: [{ rank: 1, user_id: 'u1', user: { id: 'u1', username: 'ali', display_name: 'Ali', avatar_url: null }, time_ms: 61000, best_lap_ms: 61000, drift_score: 0, vehicle_id: 'vortex_r', at: 'x', is_me: false }],
      me: { rank: 4, time_ms: 65000, best_lap_ms: 65000, drift_score: 10, vehicle_id: 'aurora_gt' },
    });
    assert.equal(b.track, 'mountain_pass');
    assert.equal(b.period, 'year');
    assert.equal(b.total, 7);
    assert.equal(b.entries[0]!.user?.username, 'ali');
    assert.equal(b.entries[0]!.timeMs, 61000);
    assert.equal(b.entries[0]!.vehicleId, 'vortex_r');
    assert.deepEqual(b.me, { rank: 4, timeMs: 65000, bestLapMs: 65000, driftScore: 10, vehicleId: 'aurora_gt' });
    assert.equal(mapRacingBoard({}).me, null);
    assert.deepEqual(mapRacingBoard(null).entries, []);
  });

  it('maps racing_history; a blocked winner has no profile; junk is dropped', () => {
    const h = mapRacingHistory([
      { session_id: 's1', at: '2026-12-12T10:00:00Z', track: 'city_night', laps: 3, mode: 'classic', drivers: 4, status: 'finished', place: 2, time_ms: 190000, best_lap_ms: 62000, drift_score: 0, vehicle_id: 'aurora_gt', winner: { user_id: 'w', user: null, time_ms: 185000, drift_score: 0 } },
      { session_id: 's2', track: 'coastal_highway', laps: 1, mode: 'drift', drivers: 2, status: 'dnf', place: null, winner: null },
      { nothing: true },
      7,
    ]);
    assert.equal(h.length, 2);
    assert.equal(h[0]!.place, 2);
    assert.deepEqual(h[0]!.winner, { userId: 'w', user: null, timeMs: 185000, driftScore: 0 });
    assert.equal(h[1]!.status, 'dnf');
    assert.equal(h[1]!.winner, null);
    assert.deepEqual(mapRacingHistory(null), []);
  });
});

describe('racing lobby (phase 4)', () => {
  it('reads the cars of the lobby and of the race view, dropping malformed entries', () => {
    const cars = racingCars({
      a: { vehicle_id: 'vortex_r', paint: 3 },
      b: { vehicle_id: 'nomad_x' },
      c: { vehicle_id: 'Bad Car', paint: 1 },
      d: { vehicle_id: 'pulse_e', paint: 1.5 },
      e: { vehicle_id: 'pulse_e', paint: 99 },
      f: 'junk',
    });
    assert.deepEqual(cars, { a: { vehicleId: 'vortex_r', paint: 3 }, b: { vehicleId: 'nomad_x', paint: 0 } });
    assert.deepEqual(racingCars(null), {});
    assert.deepEqual(racingView({ cars: { a: { vehicle_id: 'falcon_s', paint: 2 } } }).cars, { a: { vehicleId: 'falcon_s', paint: 2 } });
    assert.deepEqual(racingView({}).cars, {}, 'a server from before phase 4 has no cars');
  });

  it('a room snapshot carries the lobby: quick-match start time and the game-specific part', () => {
    const snap = mapSnapshot({ room: { id: 'r', status: 'waiting' }, lobby: { auto_start_at: '2026-12-12T10:00:20Z', cars: { a: { vehicle_id: 'aurora_gt', paint: 0 } } } });
    assert.equal(snap.lobby.autoStartAt, '2026-12-12T10:00:20Z');
    assert.deepEqual(racingCars(snap.lobby.raw.cars), { a: { vehicleId: 'aurora_gt', paint: 0 } });
    const old = mapSnapshot({ room: { id: 'r' } });
    assert.equal(old.lobby.autoStartAt, null, 'older server: no timer');
    assert.deepEqual(old.lobby.raw, {});
  });

  it('my reward of the race (phase 6): from the server only, defensive', () => {
    const v = racingView({ reward: { xp: 185, coins: 35, detail: { first_today: true, capped: false, level_before: 1, level_after: 2, streak: 3 } } });
    assert.deepEqual(v.reward, { xp: 185, coins: 35, firstToday: true, capped: false, levelBefore: 1, levelAfter: 2, streak: 3 });
    assert.equal(racingView({}).reward, null, 'older server or race not completed: no reward');
    assert.equal(racingReward(null), null);
    assert.equal(racingReward({ xp: 'lots', coins: 1 }), null);
    assert.equal(racingReward({ xp: -5, coins: 1 }), null);
    assert.deepEqual(racingReward({ xp: 0, coins: 0, detail: { capped: true, level_before: 4, level_after: 2 } }), {
      xp: 0, coins: 0, firstToday: false, capped: true, levelBefore: 4, levelAfter: 4, streak: 0,
    });
  });
});
