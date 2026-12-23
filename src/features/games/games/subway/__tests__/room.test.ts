import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { countdownCue, formatRaceTime, mapSubmitResult, mapSubwayBoard, raceSecond, standings, subwayView } from '../room.ts';

describe('subway race view and leaderboard mapping', () => {
  it('maps the server view defensively', () => {
    const v = subwayView({
      course: 'glacier', level: 'hard', seed: 99,
      start_at: '2026-12-12T10:00:06Z',
      cut_ms: 110000,
      limit_ms: 180000,
      runs: [
        { user_id: 'b', status: 'racing' },
        { user_id: 'a', status: 'finished', time_ms: 45210, attempts: 3, place: 1 },
        { user_id: 'c', status: 'weird' },
        { status: 'finished' },
      ],
    });
    assert.deepEqual(v.setup, { course: 'glacier', level: 'hard', seed: 99 });
    assert.equal(subwayView({ course: 'moon', level: 'easy', seed: 1 }).setup, null, 'a course this app does not know');
    assert.equal(v.cutMs, 110000);
    assert.equal(v.runs.length, 3, 'a run without a user is dropped');
    assert.equal(v.runs[2]!.status, 'racing', 'an unknown status is shown as racing, never as a result');
    assert.deepEqual(subwayView(null), { setup: null, startAt: null, cutMs: 180000, limitMs: 180000, runs: [] });
  });

  it('orders the board: finishers by time, then riding, then gave up, then left', () => {
    const order = standings([
      { userId: 'l', status: 'left', timeMs: null, attempts: null, place: null },
      { userId: 'd', status: 'dnf', timeMs: null, attempts: null, place: null },
      { userId: 'f2', status: 'finished', timeMs: 50000, attempts: 1, place: 2 },
      { userId: 'r', status: 'racing', timeMs: null, attempts: null, place: null },
      { userId: 'f1', status: 'finished', timeMs: 45000, attempts: 2, place: 1 },
    ]).map((r) => r.userId);
    assert.deepEqual(order, ['f1', 'f2', 'r', 'd', 'l']);
  });

  it('counts down on the server clock: get ready, 3, 2, 1, go, then nothing', () => {
    const start = '2026-12-12T10:00:06.000Z';
    const at = (iso: string, offset = 0) => raceSecond(start, offset, Date.parse(iso));
    assert.equal(at('2026-12-12T10:00:03.500Z'), -2.5);
    assert.equal(at('2026-12-12T10:00:04.500Z', 1000), -2.5, 'a phone 1 s ahead sees the same moment');
    assert.deepEqual([-5, -2.5, -1.5, -0.5, 0.2, 1.2].map((s) => countdownCue(s)), ['ready', '3', '2', '1', 'go', null]);
    assert.equal(countdownCue(null), 'ready');
    assert.equal(raceSecond(null, 0, 0), null);
  });

  it('formats race times in the language', () => {
    assert.equal(formatRaceTime(38908, 'en'), '38.908');
    assert.equal(formatRaceTime(38908, 'tr'), '38,908');
    assert.equal(formatRaceTime(65210, 'en'), '1:05.210');
    assert.equal(formatRaceTime(-5, 'en'), '0.000');
  });

  it('maps a leaderboard with my own row', () => {
    const b = mapSubwayBoard({
      mode: 'race', course: 'bosphorus', level: 'medium', period: 'week', since: '2026-12-06T21:00:00Z', total: 2,
      entries: [{ rank: 1, user: { id: 'u1', username: 'a' }, user_id: 'u1', time_ms: 45210, attempts: 3, at: 'x', is_me: true }],
      me: { rank: 1, time_ms: 45210, attempts: 3 },
    });
    assert.deepEqual([b.mode, b.course, b.level], ['race', 'bosphorus', 'medium']);
    assert.equal(b.entries[0]!.user?.username, 'a');
    assert.deepEqual(b.me, { rank: 1, timeMs: 45210, attempts: 3 });
    assert.equal(mapSubwayBoard({ period: 'month' }).period, 'day');
    assert.equal(mapSubwayBoard({}).me, null);
    assert.deepEqual(mapSubmitResult({ time_ms: 38908, attempts: 1, won: true, recorded: true, best: { day: 38908 } }).best, { day: 38908 });
  });
});
