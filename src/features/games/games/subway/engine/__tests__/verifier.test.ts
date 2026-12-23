import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CORS, handle, serviceKeyFrom } from '../../../../../../../supabase/functions/subway-verify/handler.ts';
import { sourceHash } from '../../../../../../../tools/subway/sources.mjs';
import { autopilot } from '../autopilot.ts';
import { Ride, verifyTape } from '../race.ts';
import type { RunSetup } from '../rules.ts';

const ROOT = fileURLToPath(new URL('../../../../../../../', import.meta.url));
const BUNDLE = `${ROOT}supabase/functions/subway-verify/engine.bundle.js`;

const SETUP: RunSetup = { course: 'canyon', level: 'easy', seed: 2026 };
/** A ride that finishes, as a phone would send it. */
const OWN = (() => {
  const ride = new Ride(SETUP);
  const pilot = autopilot();
  while (ride.run.finish === undefined) {
    const u = pilot(ride.run);
    if (u.jump) ride.press('jump');
    if (u.flip) ride.press('flip');
    ride.advance(1 / 120 + 1e-9, { steer: u.steer });
  }
  return { tape: ride.tape()!, ms: Math.round(ride.run.finish * 1000) };
})();
const ownTape = (): number[] => OWN.tape.slice();

const USER = '11111111-2222-4333-8444-555555555555';
const ROOM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ENV = { url: 'https://example.supabase.co', serviceKey: 'service-key-for-tests' };

interface Call {
  url: string;
  body: Record<string, unknown> | null;
  headers: Record<string, string>;
}

/** A fake Supabase: the auth endpoint knows one token, the two RPCs answer from `rpc`. */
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
  new Request('https://example.supabase.co/functions/v1/subway-verify', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const OPEN_OK = { status: 200, body: { ok: true, ...SETUP } };
const RECORD_OK = { status: 200, body: { ok: true, recorded: true, best: { day: OWN.ms, week: OWN.ms, year: OWN.ms, all: OWN.ms } } };

describe('subway-verify bundle', () => {
  it('was rebuilt after the last change to the simulation (npm run subway:verifier)', () => {
    const head = readFileSync(BUNDLE, 'utf8').split('\n', 4).join('\n');
    const m = head.match(/source-hash: ([0-9a-f]{64})/);
    assert.ok(m, 'the bundle has no source hash');
    assert.equal(m[1], sourceHash(ROOT), 'engine changed: run npm run subway:verifier and commit the bundle');
  });

  it('gives the same verdicts as the source it was built from', async () => {
    const bundle = (await import(BUNDLE)) as { verifyTape: typeof verifyTape };
    const tape = ownTape();
    assert.deepEqual(bundle.verifyTape(tape, SETUP, { solo: true }), verifyTape(tape, SETUP, { solo: true }));
    assert.equal(bundle.verifyTape(tape, SETUP).timeMs, OWN.ms);
  });
});

describe('subway-verify handler', () => {
  it('answers the browser preflight and refuses other methods', async () => {
    const { http } = fakeSupabase({});
    const pre = await handle(new Request('https://x/f', { method: 'OPTIONS' }), ENV, http);
    assert.equal(pre.status, 200);
    assert.equal(pre.headers.get('Access-Control-Allow-Origin'), CORS['Access-Control-Allow-Origin']);
    assert.equal((await handle(new Request('https://x/f', { method: 'GET' }), ENV, http)).status, 405);
  });

  it('refuses a caller without a valid session before touching the database', async () => {
    const { http, calls } = fakeSupabase({ subway_submit_open: OPEN_OK });
    const res = await handle(post({ mode: 'solo', tape: ownTape(), setup: SETUP }, 'stolen'), ENV, http);
    assert.equal(res.status, 401);
    assert.equal(calls.filter((c) => c.url.includes('/rpc/')).length, 0);
  });

  it('refuses malformed requests', async () => {
    const { http } = fakeSupabase({ subway_submit_open: OPEN_OK });
    assert.equal((await handle(post('{nope'), ENV, http)).status, 400);
    assert.equal((await handle(post({ mode: 'duo', tape: [] }), ENV, http)).status, 400);
    assert.equal((await handle(post({ mode: 'race', room: 'not-a-uuid', tape: [] }), ENV, http)).status, 400);
    assert.equal((await handle(post('x'.repeat(300 * 1024)), ENV, http)).status, 413);
  });

  it('records the time of the replay, never a time sent by the phone', async () => {
    const { http, calls } = fakeSupabase({ subway_submit_open: OPEN_OK, subway_submit_record: RECORD_OK });
    const res = await handle(post({ mode: 'race', room: ROOM, tape: ownTape(), time_ms: 1000, setup: { ...SETUP, course: 'reef' } }), ENV, http);
    assert.equal(res.status, 200);
    const out = (await res.json()) as Record<string, unknown>;
    assert.equal(out.time_ms, OWN.ms);
    const rec = calls.find((c) => c.url.endsWith('/rpc/subway_submit_record'))!;
    assert.deepEqual(rec.body, { p_user: USER, p_mode: 'race', p_room: ROOM, p_time_ms: OWN.ms, p_attempts: 1, p_won: false, p_course: 'canyon', p_level: 'easy', p_seed: 2026 }, 'the setup of the room, not the one the phone sent');
    assert.equal(rec.headers.Authorization, `Bearer ${ENV.serviceKey}`);
    const open = calls.find((c) => c.url.endsWith('/rpc/subway_submit_open'))!;
    assert.deepEqual(open.body, { p_user: USER, p_mode: 'race', p_room: ROOM });
  });

  it('refuses a tape the simulation does not reproduce, and records nothing', async () => {
    const { http, calls } = fakeSupabase({ subway_submit_open: OPEN_OK, subway_submit_record: RECORD_OK });
    const bad = ownTape();
    bad.push(1, 30);
    const res = await handle(post({ mode: 'solo', tape: bad, setup: SETUP }), ENV, http);
    assert.equal(res.status, 422);
    assert.deepEqual(await res.json(), { error: 'rejected', reason: 'mismatch' });
    const other = await handle(post({ mode: 'solo', tape: ownTape(), setup: { ...SETUP, seed: 7 } }), ENV, http);
    assert.equal(other.status, 422, 'a tape of other obstacles');
    const none = await handle(post({ mode: 'solo', tape: ownTape() }), ENV, http);
    assert.deepEqual(await none.json(), { error: 'rejected', reason: 'format' }, 'an older app sends no setup');
    assert.equal(calls.filter((c) => c.url.endsWith('/rpc/subway_submit_record')).length, 0);
  });

  it('passes the database refusal codes on (rate limit, race over, too fast)', async () => {
    const limited = fakeSupabase({ subway_submit_open: { status: 400, body: { code: 'P0001', message: 'rate_limited' } } });
    const r1 = await handle(post({ mode: 'solo', tape: ownTape(), setup: SETUP }), ENV, limited.http);
    assert.equal(r1.status, 429);
    assert.deepEqual(await r1.json(), { error: 'rate_limited' });
    const fast = fakeSupabase({ subway_submit_open: OPEN_OK, subway_submit_record: { status: 400, body: { code: 'P0001', message: 'too_fast' } } });
    const r2 = await handle(post({ mode: 'race', room: ROOM, tape: ownTape() }), ENV, fast.http);
    assert.equal(r2.status, 409);
    assert.equal(((await r2.json()) as { error: string }).error, 'too_fast');
    const odd = fakeSupabase({ subway_submit_open: { status: 500, body: { message: 'connection reset by peer' } } });
    assert.deepEqual(await (await handle(post({ mode: 'solo', tape: ownTape(), setup: SETUP }), ENV, odd.http)).json(), { error: 'server_error' });
  });

  it('takes the legacy service key or the first new secret key from the runtime', () => {
    assert.equal(serviceKeyFrom((n) => ({ SUPABASE_SERVICE_ROLE_KEY: 'a' })[n]), 'a');
    assert.equal(serviceKeyFrom((n) => ({ SUPABASE_SECRET_KEYS: '{"default":"b"}' })[n]), 'b');
    assert.equal(serviceKeyFrom(() => undefined), '');
  });
});
