import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { drive, ENTRY, SETTINGS } from '../racing/engine/__tests__/support.ts';
import { SNAPSHOT_EVERY_TICKS } from '../racing/engine/config.ts';
import { decodeSnapshots, encodeSnapshots } from '../racing/engine/tape.ts';
import { autopilot } from '../subway/engine/autopilot.ts';
import { Ride } from '../subway/engine/race.ts';
import type { RunSetup } from '../subway/engine/rules.ts';
import { judgeRun, MAX_TAPE, type Answer, type RaceBank } from '../raceJudge.ts';
import { sendRun } from '../../services/sendRun.ts';

const USER = '11111111-2222-4333-8444-555555555555';
const ROOM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const CAR = { vehicleId: ENTRY.vehicleId, paint: ENTRY.paint };
const race = drive();
const OPEN = { user: USER, settings: { track: SETTINGS.trackId, laps: SETTINGS.laps, mode: SETTINGS.mode, nitro: SETTINGS.nitro }, slot: ENTRY.slot, car: null as unknown };
const SETUP: RunSetup = { course: 'canyon', level: 'easy', seed: 2026 };
const ride = (() => {
  const r = new Ride(SETUP);
  const pilot = autopilot();
  while (r.run.finish === undefined) {
    const u = pilot(r.run);
    if (u.jump) r.press('jump');
    if (u.flip) r.press('flip');
    r.advance(1 / 120 + 1e-9, { steer: u.steer });
  }
  return { tape: r.tape()!, ms: Math.round(r.run.finish * 1000) };
})();

function bank(opened: Answer, written: Answer = { ok: true, data: { ok: true, recorded: true, best: { day: 1 } } }) {
  const asked: unknown[][] = [];
  const doors: RaceBank = { open: async (...a) => { asked.push(['open', ...a]); return opened; }, record: async (...a) => { asked.push(a); return written; } };
  return { asked, doors };
}
const racing = (over: object = {}) => JSON.stringify({ room: ROOM, car: CAR, tape: race.tape, ...over });
const solo = (over: object = {}) => JSON.stringify({ mode: 'solo', room: null, tape: ride.tape, setup: SETUP, ...over });

describe('the judge of the races', () => {
  it('racing: writes the numbers of the replay under the name the login has, never what the phone claims', async () => {
    const b = bank({ ok: true, data: OPEN });
    const v = await judgeRun('racing', racing({ time_ms: 1, user: ROOM, settings: { laps: 9 }, slot: 0 }), b.doors);
    assert.deepEqual(v, { status: 200, body: { ok: true, time_ms: race.result.timeMs, best_lap_ms: race.result.bestLapMs, drift_score: race.result.driftScore } });
    assert.deepEqual(b.asked, [['open', 'racing', 'race', ROOM], ['racing_submit_record', {
      p_user: USER, p_room: ROOM, p_time_ms: race.result.timeMs, p_best_lap_ms: race.result.bestLapMs, p_drift_score: race.result.driftScore, p_vehicle: CAR.vehicleId,
    }]]);
  });

  it('racing: another place on the grid, another car than in the waiting room or a changed tape writes nothing', async () => {
    const lobby = { vehicle_id: CAR.vehicleId, paint: CAR.paint };
    const snaps = decodeSnapshots(race.tape.snaps, Math.floor(race.tape.ticks / SNAPSHOT_EVERY_TICKS))!;
    snaps[1]![27] = snaps[1]![27]! + 30;
    const cases: [object, object, string][] = [
      [{ ...OPEN, slot: 0 }, {}, 'diverged'],
      [{ ...OPEN, car: lobby }, { car: { vehicleId: 'vortex_r', paint: CAR.paint } }, 'car_mismatch'],
      [{ ...OPEN, car: lobby }, { car: null }, 'car_mismatch'],
      [{ ...OPEN, car: { ...lobby, vehicle_id: 'vortex_r' } }, { car: { vehicleId: 'vortex_r', paint: CAR.paint } }, 'diverged'],
      [OPEN, { tape: { ...race.tape, snaps: encodeSnapshots(snaps) } }, 'diverged'],
      [OPEN, { tape: { v: 1 } }, 'bad_tape'],
    ];
    for (const [open, over, reason] of cases) {
      const b = bank({ ok: true, data: open });
      assert.deepEqual(await judgeRun('racing', racing(over), b.doors), { status: 422, body: { error: 'rejected', reason } }, reason);
      assert.equal(b.asked.length, 1);
    }
    assert.equal((await judgeRun('racing', racing(), bank({ ok: true, data: { ...OPEN, car: lobby } }).doors)).status, 200);
  });

  it('subway: alone the setup is the player\'s, in a race the room\'s', async () => {
    const b = bank({ ok: true, data: { user: USER } });
    const v = await judgeRun('subway', solo(), b.doors);
    assert.deepEqual([v.status, v.body.time_ms, v.body.recorded, v.body.best], [200, ride.ms, true, { day: 1 }]);
    assert.deepEqual([b.asked[0], (b.asked[1]![1] as Record<string, unknown>).p_seed, (b.asked[1]![1] as Record<string, unknown>).p_room], [['open', 'subway', 'solo', null], SETUP.seed, null]);
    const inRace = (data: object) => judgeRun('subway', JSON.stringify({ mode: 'race', room: ROOM, tape: ride.tape, setup: SETUP }), bank({ ok: true, data: { user: USER, ...data } }).doors);
    assert.equal((await inRace(SETUP)).status, 200);
    assert.equal((await inRace({ ...SETUP, seed: 7 })).status, 422, 'the phone cannot bring its own obstacles');
    assert.equal((await inRace({})).status, 422);
    assert.equal((await judgeRun('subway', solo({ setup: null }), bank({ ok: true, data: { user: USER } }).doors)).status, 422);
  });

  it('refuses a broken letter before anybody is asked, and passes on what the database says', async () => {
    const b = bank({ ok: true, data: OPEN });
    for (const [raw, status] of [['{no', 400], ['null', 400], ['7', 400], [racing({ room: 'x' }), 400], [racing({ room: null }), 400], ['x'.repeat(MAX_TAPE + 1), 413]] as const) assert.equal((await judgeRun('racing', raw, b.doors)).status, status, raw.slice(0, 20));
    for (const mode of [undefined, 'racing', null]) assert.equal((await judgeRun('subway', solo({ mode }), b.doors)).status, 400);
    assert.equal((await judgeRun('subway', JSON.stringify({ mode: 'race', tape: ride.tape }), b.doors)).status, 400);
    assert.equal(b.asked.length, 0);
    for (const [code, status] of [['not_signed_in', 401], ['rate_limited', 429], ['not_a_player', 403], ['already_finished', 409], ['server_error', 502]] as const) {
      assert.deepEqual(await judgeRun('racing', racing(), bank({ ok: false, code }).doors), { status, body: { error: code } });
    }
    assert.equal((await judgeRun('racing', racing(), bank({ ok: true, data: { ...OPEN, user: undefined } }).doors)).status, 502, 'nobody\'s result');
    assert.deepEqual(await judgeRun('racing', racing(), bank({ ok: true, data: OPEN }, { ok: false, code: 'too_fast' }).doors), { status: 409, body: { error: 'too_fast', time_ms: race.result.timeMs } });
  });
});

describe('the letter to the judge', () => {
  const ask = (answer: () => Response | Promise<Response>) => sendRun('https://g/race', 'racing', 't', { a: 1 }, (async () => answer()) as unknown as typeof fetch);
  it('takes results and refusals as answers, and nothing else', async () => {
    assert.deepEqual(await ask(() => Response.json({ ok: true, time_ms: 5 })), { data: { ok: true, time_ms: 5 } });
    assert.deepEqual(await ask(() => Response.json({ error: 'too_fast' }, { status: 409 })), { error: 'too_fast' });
    for (const other of [() => Response.json({ error: 'server_error' }, { status: 502 }), () => new Response('not found', { status: 404 }), () => new Response('<html>'), () => Promise.reject(new TypeError('Network request failed'))]) assert.equal(await ask(other), null);
  });
});
