import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CORS, handle, MAX_BODY, serviceKeyFrom } from '../../../../../../../supabase/functions/racing-verify/handler.ts';
import { sourceHash } from '../../../../../../../tools/racing/sources.mjs';
import { SNAPSHOT_EVERY_TICKS } from '../config.ts';
import { decodeSnapshots, encodeSnapshots } from '../tape.ts';
import { verifySubmission } from '../verify.ts';
import { PAINTS, VEHICLES } from '../vehicles.ts';
import { drive, ENTRY, SETTINGS } from './support.ts';

const ROOT = fileURLToPath(new URL('../../../../../../../', import.meta.url));
const BUNDLE = `${ROOT}supabase/functions/racing-verify/engine.bundle.js`;

const USER = '11111111-2222-4333-8444-555555555555';
const ROOM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ENV = { url: 'https://example.supabase.co', serviceKey: 'service-key-for-tests' };
/** What racing_submit_open answers: the room's settings (database shape) and the driver's slot. */
const ROOM_SETTINGS = { track: SETTINGS.trackId, laps: SETTINGS.laps, mode: SETTINGS.mode, nitro: SETTINGS.nitro };
const OPEN_OK = { status: 200, body: { ok: true, start_at: '2026-12-12T10:00:00Z', settings: ROOM_SETTINGS, slot: ENTRY.slot } };
const RECORD_OK = { status: 200, body: { ok: true } };
const CAR = { vehicleId: ENTRY.vehicleId, paint: ENTRY.paint };

const honest = drive();

interface Call {
  url: string;
  body: Record<string, unknown> | null;
  headers: Record<string, string>;
}

/** A fake Supabase: the auth endpoint knows one token, the RPCs answer from `rpc`. */
function fakeSupabase(rpc: Record<string, { status: number; body: unknown }>) {
  const calls: Call[] = [];
  const http = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null, headers });
    if (url.endsWith('/auth/v1/user')) {
      return headers.Authorization === 'Bearer good-token'
        ? new Response(JSON.stringify({ id: USER }), { status: 200 })
        : new Response('{"message":"bad jwt"}', { status: 401 });
    }
    const name = url.split('/rpc/')[1] ?? '';
    const r = rpc[name] ?? { status: 404, body: { message: 'not found' } };
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as typeof fetch;
  return { http, calls };
}

const post = (body: unknown, token = 'good-token') =>
  new Request('https://example.supabase.co/functions/v1/racing-verify', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('racing-verify bundle', () => {
  it('was rebuilt after the last change to the engine (npm run racing:verifier)', () => {
    const head = readFileSync(BUNDLE, 'utf8').split('\n', 4).join('\n');
    const m = head.match(/source-hash: ([0-9a-f]{64})/);
    assert.ok(m, 'the bundle has no source hash');
    assert.equal(m[1], sourceHash(ROOT), 'engine changed: run npm run racing:verifier and commit the bundle');
  });

  it('gives the same verdict as the source it was built from', async () => {
    const bundle = (await import(BUNDLE)) as { verifySubmission: typeof verifySubmission };
    const a = bundle.verifySubmission(ROOM_SETTINGS, ENTRY.slot, CAR, honest.tape);
    const b = verifySubmission(ROOM_SETTINGS, ENTRY.slot, CAR, honest.tape);
    assert.deepEqual(a, b);
    assert.ok(a.ok && a.result.timeMs === honest.result.timeMs);
  });

  it('refuses malformed room settings, car and tape before replaying', () => {
    assert.equal(verifySubmission(null, 0, CAR, honest.tape).ok, false);
    assert.equal(verifySubmission({ ...ROOM_SETTINGS, mode: 'demolition' }, 0, CAR, honest.tape).ok, false);
    assert.equal(verifySubmission(ROOM_SETTINGS, '3', CAR, honest.tape).ok, false);
    assert.equal(verifySubmission(ROOM_SETTINGS, 3, { vehicleId: 7 }, honest.tape).ok, false);
    assert.equal(verifySubmission(ROOM_SETTINGS, 3, CAR, { v: 1 }).ok, false);
  });
});

describe('racing-verify handler', () => {
  it('answers the browser preflight and refuses other methods', async () => {
    const { http } = fakeSupabase({});
    const pre = await handle(new Request('https://x/f', { method: 'OPTIONS' }), ENV, http);
    assert.equal(pre.status, 200);
    assert.equal(pre.headers.get('Access-Control-Allow-Origin'), CORS['Access-Control-Allow-Origin']);
    assert.equal((await handle(new Request('https://x/f', { method: 'GET' }), ENV, http)).status, 405);
    assert.equal((await handle(post({}), { url: '', serviceKey: '' }, http)).status, 500);
  });

  it('refuses a caller without a valid session before touching the database', async () => {
    const { http, calls } = fakeSupabase({ racing_submit_open: OPEN_OK });
    const res = await handle(post({ room: ROOM, car: CAR, tape: honest.tape }, 'stolen'), ENV, http);
    assert.equal(res.status, 401);
    assert.equal(calls.filter((c) => c.url.includes('/rpc/')).length, 0);
  });

  it('refuses malformed requests', async () => {
    const { http } = fakeSupabase({ racing_submit_open: OPEN_OK });
    assert.equal((await handle(post('{nope'), ENV, http)).status, 400);
    assert.equal((await handle(post({ room: 'not-a-uuid', car: CAR, tape: honest.tape }), ENV, http)).status, 400);
    assert.equal((await handle(post('x'.repeat(MAX_BODY + 1)), ENV, http)).status, 413);
  });

  it('records the replay\'s time, best lap and drift score, never numbers sent by the phone', async () => {
    const { http, calls } = fakeSupabase({ racing_submit_open: OPEN_OK, racing_submit_record: RECORD_OK });
    const res = await handle(post({ room: ROOM, car: CAR, tape: honest.tape, time_ms: 1000, slot: 0, settings: { laps: 1 } }), ENV, http);
    assert.equal(res.status, 200);
    const out = (await res.json()) as Record<string, unknown>;
    assert.equal(out.time_ms, honest.result.timeMs);
    const rec = calls.find((c) => c.url.endsWith('/rpc/racing_submit_record'))!;
    assert.deepEqual(rec.body, {
      p_user: USER, p_room: ROOM, p_time_ms: honest.result.timeMs, p_best_lap_ms: honest.result.bestLapMs,
      p_drift_score: honest.result.driftScore, p_vehicle: ENTRY.vehicleId,
    });
    assert.equal(rec.headers.Authorization, `Bearer ${ENV.serviceKey}`);
    const open = calls.find((c) => c.url.endsWith('/rpc/racing_submit_open'))!;
    assert.deepEqual(open.body, { p_user: USER, p_room: ROOM });
  });

  it('uses the slot and settings from the database: the same tape on another slot is refused', async () => {
    const { http, calls } = fakeSupabase({ racing_submit_open: { status: 200, body: { ...OPEN_OK.body, slot: 0 } }, racing_submit_record: RECORD_OK });
    const res = await handle(post({ room: ROOM, car: CAR, tape: honest.tape }), ENV, http);
    assert.equal(res.status, 422);
    assert.equal(calls.filter((c) => c.url.endsWith('/rpc/racing_submit_record')).length, 0);
  });

  it('replays with the car chosen in the lobby and refuses a phone that drove another one', async () => {
    const lobby = { status: 200, body: { ...OPEN_OK.body, car: { vehicle_id: ENTRY.vehicleId, paint: ENTRY.paint } } };
    const ok = fakeSupabase({ racing_submit_open: lobby, racing_submit_record: RECORD_OK });
    const res = await handle(post({ room: ROOM, car: CAR, tape: honest.tape }), ENV, ok.http);
    assert.equal(res.status, 200);
    assert.equal(ok.calls.find((c) => c.url.endsWith('/rpc/racing_submit_record'))!.body!.p_vehicle, ENTRY.vehicleId);

    for (const other of [{ vehicleId: 'vortex_r', paint: ENTRY.paint }, { vehicleId: ENTRY.vehicleId, paint: ENTRY.paint + 1 }, null]) {
      const bad = fakeSupabase({ racing_submit_open: lobby, racing_submit_record: RECORD_OK });
      const r = await handle(post({ room: ROOM, car: other, tape: honest.tape }), ENV, bad.http);
      assert.equal(r.status, 422);
      assert.equal(((await r.json()) as { reason: string }).reason, 'car_mismatch');
      assert.equal(bad.calls.filter((c) => c.url.endsWith('/rpc/racing_submit_record')).length, 0);
    }
    // The tape was driven with another car, though the phone claims the lobby's: the replay does not match.
    const swapped = { status: 200, body: { ...OPEN_OK.body, car: { vehicle_id: 'vortex_r', paint: ENTRY.paint } } };
    const sw = fakeSupabase({ racing_submit_open: swapped, racing_submit_record: RECORD_OK });
    const r = await handle(post({ room: ROOM, car: { vehicleId: 'vortex_r', paint: ENTRY.paint }, tape: honest.tape }), ENV, sw.http);
    assert.equal(r.status, 422);
    assert.equal(sw.calls.filter((c) => c.url.endsWith('/rpc/racing_submit_record')).length, 0);
  });

  it('knows the same cars and paints as the database (the newest migration that defines _racing_car_ok)', () => {
    // Phase 4 (racing_lobby) defined it with paints 0..7; phase 6 (racing_rewards) widened the range to the reward paints.
    const dir = `${ROOT}supabase/migrations/`;
    const file = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().reverse()
      .find((f) => readFileSync(dir + f, 'utf8').includes('create or replace function public._racing_car_ok('));
    assert.ok(file, '_racing_car_ok not defined in any migration');
    const sql = readFileSync(dir + file, 'utf8');
    const m = sql.match(/select vehicle in \(([^)]*)\) and paint between 0 and (\d+);/);
    assert.ok(m, '_racing_car_ok not found');
    const ids = m[1]!.split(',').map((x) => x.trim().replace(/'/g, ''));
    assert.deepEqual(ids, VEHICLES.map((v) => v.id));
    assert.equal(Number(m[2]), PAINTS.length - 1);
  });

  it('refuses a tampered tape and records nothing', async () => {
    const snaps = decodeSnapshots(honest.tape.snaps, Math.floor(honest.tape.ticks / SNAPSHOT_EVERY_TICKS))!;
    snaps[1]![27] = snaps[1]![27]! + 30; // jump 30 m along the lap
    const { http, calls } = fakeSupabase({ racing_submit_open: OPEN_OK, racing_submit_record: RECORD_OK });
    const res = await handle(post({ room: ROOM, car: CAR, tape: { ...honest.tape, snaps: encodeSnapshots(snaps) } }), ENV, http);
    assert.equal(res.status, 422);
    assert.equal(((await res.json()) as { reason: string }).reason, 'diverged');
    assert.equal(calls.filter((c) => c.url.endsWith('/rpc/racing_submit_record')).length, 0);
  });

  it('passes database refusals on with a matching status', async () => {
    for (const [code, status] of [['rate_limited', 429], ['not_a_player', 403], ['already_finished', 409], ['not_racing', 409]] as const) {
      const { http } = fakeSupabase({ racing_submit_open: { status: 400, body: { message: code } } });
      const res = await handle(post({ room: ROOM, car: CAR, tape: honest.tape }), ENV, http);
      assert.equal(res.status, status, code);
      assert.equal(((await res.json()) as { error: string }).error, code);
    }
    const { http } = fakeSupabase({ racing_submit_open: OPEN_OK, racing_submit_record: { status: 400, body: { message: 'too_fast' } } });
    const res = await handle(post({ room: ROOM, car: CAR, tape: honest.tape }), ENV, http);
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as { error: string }).error, 'too_fast');
  });

  it('reads the service key from either runtime variable', () => {
    assert.equal(serviceKeyFrom((n) => (n === 'SUPABASE_SERVICE_ROLE_KEY' ? 'legacy' : undefined)), 'legacy');
    assert.equal(serviceKeyFrom((n) => (n === 'SUPABASE_SECRET_KEYS' ? '{"default":"new"}' : undefined)), 'new');
    assert.equal(serviceKeyFrom(() => undefined), '');
  });
});
