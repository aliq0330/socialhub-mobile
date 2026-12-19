import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CORS, handle, objectsFrom, serviceKeyFrom, STORAGE_BATCH } from '../../../../supabase/functions/account-delete/handler.ts';

const ENV = { url: 'https://example.supabase.co', serviceKey: 'service-key-for-tests' };
const USER = '11111111-2222-4333-8444-555555555555';
const REQUEST = '99999999-2222-4333-8444-555555555555';

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  headers: Record<string, string>;
}

interface Answers {
  begin?: { status: number; body: unknown };
  finish?: { status: number; body: unknown };
  storage?: number;
  authDelete?: number;
}

/** A fake Supabase: Auth knows one token; RPCs, Storage and the admin delete answer as configured. */
function fakeSupabase(a: Answers = {}) {
  const calls: Call[] = [];
  const http = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null, headers });
    if (url.endsWith('/auth/v1/user')) {
      return headers.Authorization === 'Bearer good-token'
        ? new Response(JSON.stringify({ id: USER }), { status: 200 })
        : new Response('{"message":"bad jwt"}', { status: 401 });
    }
    if (url.endsWith('/rpc/account_delete_begin')) {
      const r = a.begin ?? { status: 200, body: { request_id: REQUEST, objects: [] } };
      return new Response(JSON.stringify(r.body), { status: r.status });
    }
    if (url.endsWith('/rpc/account_delete_finish')) {
      const ok = (JSON.parse(String(init?.body)) as { p_ok: boolean }).p_ok;
      const r = a.finish ?? { status: 200, body: { status: ok ? 'completed' : 'failed' } };
      return new Response(JSON.stringify(r.body), { status: r.status });
    }
    if (url.includes('/storage/v1/object/')) {
      const prefixes = (JSON.parse(String(init?.body)) as { prefixes: string[] }).prefixes;
      return new Response(JSON.stringify(prefixes.map((name) => ({ name }))), { status: a.storage ?? 200 });
    }
    if (url.includes('/auth/v1/admin/users/')) return new Response('{}', { status: a.authDelete ?? 200 });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { http, calls };
}

const post = (body: unknown, token = 'good-token') =>
  new Request('https://example.supabase.co/functions/v1/account-delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('account-delete Edge Function', () => {
  it('answers CORS preflight and refuses other methods and a missing server key', async () => {
    const { http } = fakeSupabase();
    const pre = await handle(new Request('https://x/f', { method: 'OPTIONS' }), ENV, http);
    assert.equal(pre.headers.get('Access-Control-Allow-Origin'), CORS['Access-Control-Allow-Origin']);
    assert.equal((await handle(new Request('https://x/f', { method: 'GET' }), ENV, http)).status, 405);
    assert.equal((await handle(post({ confirm: 'me' }), { url: ENV.url, serviceKey: '' }, http)).status, 500);
  });

  it('refuses a caller without a valid session and never touches the database', async () => {
    const { http, calls } = fakeSupabase();
    assert.equal((await handle(post({ confirm: 'me' }, 'stolen'), ENV, http)).status, 401);
    assert.ok(!calls.some((c) => c.url.includes('/rpc/') || c.method === 'DELETE'));
  });

  it('takes the user id from Auth, never from the body', async () => {
    const { http, calls } = fakeSupabase();
    const res = await handle(post({ confirm: 'me', user_id: '00000000-0000-4000-8000-000000000000' }), ENV, http);
    assert.equal(res.status, 200);
    const begin = calls.find((c) => c.url.endsWith('/rpc/account_delete_begin'));
    assert.equal(begin?.body?.p_user, USER);
    assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.endsWith(`/auth/v1/admin/users/${USER}`)));
  });

  it('validates the body before calling the database', async () => {
    const { http, calls } = fakeSupabase();
    assert.equal((await handle(post('not json'), ENV, http)).status, 400);
    assert.equal((await handle(post({}), ENV, http)).status, 400);
    assert.equal((await handle(post({ confirm: 'x'.repeat(65) }), ENV, http)).status, 400);
    assert.equal((await handle(post({ confirm: 'x'.repeat(3000) }), ENV, http)).status, 413);
    assert.ok(!calls.some((c) => c.url.includes('/rpc/')));
  });

  it('passes the database refusal through (wrong username, rate limit)', async () => {
    const wrong = fakeSupabase({ begin: { status: 400, body: { message: 'confirm_mismatch' } } });
    const r1 = await handle(post({ confirm: 'nope' }), ENV, wrong.http);
    assert.equal(r1.status, 400);
    assert.deepEqual(await r1.json(), { error: 'confirm_mismatch' });
    assert.ok(!wrong.calls.some((c) => c.method === 'DELETE'));
    const busy = fakeSupabase({ begin: { status: 400, body: { message: 'rate_limited' } } });
    assert.equal((await handle(post({ confirm: 'me' }), ENV, busy.http)).status, 429);
  });

  it('removes the listed files in batches, deletes the user, and records completion', async () => {
    const objects = Array.from({ length: STORAGE_BATCH + 5 }, (_, i) => ({ bucket: 'chat-images', path: `c/${USER}/${i}.jpg` }));
    objects.push({ bucket: 'avatars', path: `${USER}/face.png` });
    const { http, calls } = fakeSupabase({ begin: { status: 200, body: { request_id: REQUEST, objects } } });
    const res = await handle(post({ confirm: 'me' }), ENV, http);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, files_removed: STORAGE_BATCH + 6 });
    const storage = calls.filter((c) => c.url.includes('/storage/v1/object/'));
    assert.equal(storage.length, 3);
    assert.ok(storage.every((c) => c.headers.Authorization === `Bearer ${ENV.serviceKey}`));
    const order = calls.map((c) => (c.url.includes('/storage/') ? 'storage' : c.url.includes('/admin/users/') ? 'auth' : c.url.split('/').pop()));
    assert.deepEqual(order.slice(-2), ['auth', 'account_delete_finish']);
    const finish = calls.find((c) => c.url.endsWith('/rpc/account_delete_finish'));
    assert.deepEqual(finish?.body, { p_request: REQUEST, p_ok: true, p_objects: STORAGE_BATCH + 6, p_error: null });
  });

  it('records a failure and keeps the user when Storage fails', async () => {
    const { http, calls } = fakeSupabase({
      begin: { status: 200, body: { request_id: REQUEST, objects: [{ bucket: 'avatars', path: `${USER}/a.png` }] } },
      storage: 500,
    });
    const res = await handle(post({ confirm: 'me' }), ENV, http);
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: 'deletion_failed', reason: 'storage_failed' });
    assert.ok(!calls.some((c) => c.url.includes('/admin/users/')));
    assert.equal(calls.find((c) => c.url.endsWith('/rpc/account_delete_finish'))?.body?.p_ok, false);
  });

  it('records a failure when Auth refuses the deletion', async () => {
    const { http, calls } = fakeSupabase({ authDelete: 500 });
    const res = await handle(post({ confirm: 'me' }), ENV, http);
    assert.equal(res.status, 502);
    assert.equal(calls.find((c) => c.url.endsWith('/rpc/account_delete_finish'))?.body?.p_error, 'auth_delete_failed');
  });

  it('does not report success unless the database confirms completion', async () => {
    const { http } = fakeSupabase({ finish: { status: 200, body: { status: 'failed' } } });
    assert.equal((await handle(post({ confirm: 'me' }), ENV, http)).status, 502);
  });

  it('keeps only well-formed files in the buckets it may empty', () => {
    assert.deepEqual(
      objectsFrom({
        objects: [
          { bucket: 'avatars', path: 'u/a.png' },
          { bucket: 'avatar-assets', path: 'models/man.glb' },
          { bucket: 'chat-files', path: '../escape' },
          { bucket: 'chat-files', path: '' },
          { bucket: 7, path: 'x' },
        ],
      }),
      [{ bucket: 'avatars', path: 'u/a.png' }],
    );
    assert.deepEqual(objectsFrom(null), []);
  });

  it('also empties the two post buckets (photos and videos of posts)', () => {
    assert.deepEqual(
      objectsFrom({ objects: [{ bucket: 'post-images', path: 'p/u/a.jpg' }, { bucket: 'post-videos', path: 'p/u/v.mp4' }, { bucket: 'post-audio', path: 'p/u/x' }] }),
      [{ bucket: 'post-images', path: 'p/u/a.jpg' }, { bucket: 'post-videos', path: 'p/u/v.mp4' }],
    );
  });

  it('reads the service key from either runtime variable', () => {
    assert.equal(serviceKeyFrom((n) => (n === 'SUPABASE_SERVICE_ROLE_KEY' ? 'legacy' : undefined)), 'legacy');
    assert.equal(serviceKeyFrom((n) => (n === 'SUPABASE_SECRET_KEYS' ? '{"default":"new"}' : undefined)), 'new');
    assert.equal(serviceKeyFrom(() => undefined), '');
  });
});
