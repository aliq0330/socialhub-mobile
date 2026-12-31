import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { handle, PUSH_BATCH, sentence } from '../../../../supabase/functions/server-jobs/handler.ts';
import { TEXTS } from '../../../../supabase/functions/server-jobs/texts.ts';

const ENV = { url: 'https://example.supabase.co', serviceKey: 'service-key-for-tests', expoToken: '' };
type Answer = (body: Record<string, unknown>) => { status?: number; body: unknown };

function fake(answers: Record<string, Answer>) {
  const calls: { at: string; method: string; body: Record<string, unknown> & unknown[]; auth: string | undefined }[] = [];
  const http = (async (input: string | URL | Request, init?: RequestInit) => {
    const at = String(input).replace(`${ENV.url}/rest/v1/rpc/`, '').replace(ENV.url, '');
    const body = JSON.parse(String(init?.body)) as Record<string, unknown> & unknown[];
    calls.push({ at, method: init?.method ?? 'GET', body, auth: (init?.headers as Record<string, string>).Authorization });
    const a = answers[at]?.(body) ?? { body: null };
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200 });
  }) as typeof fetch;
  return { http, calls, of: (at: string) => calls.filter((c) => c.at === at) };
}
const run = async (job: unknown, http: typeof fetch) => {
  const res = await handle(new Request('https://f/', { method: 'POST', body: JSON.stringify({ job }) }), ENV, http);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const SEND = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS = 'https://exp.host/--/api/v2/push/getReceipts';
const note = (id: string, phones: { token: string; language: string }[], type = 'friend_request_received') => ({ id, type, params: { sender_name: 'Ada', user_id: 'u' }, conversation_id: null, phones });

describe('server-jobs: notifications on phones', () => {
  it('says it in the language of the person, on every phone they have', async () => {
    const f = fake({
      push_claim: () => ({ body: [note('n1', [{ token: 'T1', language: 'tr' }, { token: 'T2', language: 'en' }])] }),
      [SEND]: (b) => ({ body: { data: (b as unknown as unknown[]).map((_, i) => ({ status: 'ok', id: `r${i}` })) } }),
    });
    assert.deepEqual((await run('push', f.http)).body, { waiting: 1, sent: 2 });
    const sent = f.of(SEND)[0]!.body as unknown as { to: string; body: string; data: { type: string } }[];
    assert.deepEqual(sent.map((m) => m.to), ['T1', 'T2']);
    assert.notEqual(sent[0]!.body, sent[1]!.body);
    assert.ok(sent.every((m) => m.body.includes('Ada') && !m.body.includes('{{') && m.data.type === 'friend_request_received'));
    assert.equal(f.of(SEND)[0]!.auth, undefined, 'the service key never leaves for Expo');
    assert.deepEqual(f.of('push_sent')[0]!.body.tickets, [{ id: 'r0', token: 'T1' }, { id: 'r1', token: 'T2' }]);
  });

  it('lets the rows wait again when Expo does not answer, and forgets a phone that is gone', async () => {
    const down = fake({ push_claim: () => ({ body: [note('n1', [{ token: 'T1', language: 'tr' }])] }), [SEND]: () => ({ status: 503, body: {} }) });
    assert.deepEqual((await run('push', down.http)).body, { waiting: 1, sent: 0 });
    assert.deepEqual(down.of('push_release')[0]!.body.ids, ['n1']);
    const gone = fake({ push_claim: () => ({ body: [note('n1', [{ token: 'T1', language: 'tr' }])] }), [SEND]: () => ({ body: { data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] } }) });
    await run('push', gone.http);
    assert.deepEqual(gone.of('push_sent')[0]!.body, { tickets: [], gone: ['T1'] });
    const later = fake({ push_receipts_due: () => ({ body: [{ id: 'r1', token: 'T1' }, { id: 'r2', token: 'T2' }] }), [RECEIPTS]: () => ({ body: { data: { r1: { status: 'error', details: { error: 'DeviceNotRegistered' } }, r2: { status: 'ok' } } } }), files_turn: () => ({ body: false }) });
    assert.deepEqual((await run('tidy', later.http)).body, { phones: 1, files: 0 });
    assert.deepEqual(later.of('push_sent')[0]!.body.gone, ['T1']);
  });

  it('sends in batches', async () => {
    const phones = Array.from({ length: PUSH_BATCH + 5 }, (_, i) => ({ token: `T${i}`, language: 'tr' }));
    const f = fake({ push_claim: () => ({ body: [note('n1', phones)] }), [SEND]: (b) => ({ body: { data: (b as unknown as unknown[]).map((_, i) => ({ status: 'ok', id: String(i) })) } }) });
    assert.equal((await run('push', f.http)).body.sent, PUSH_BATCH + 5);
    assert.deepEqual(f.of(SEND).map((c) => (c.body as unknown as unknown[]).length), [PUSH_BATCH, 5]);
  });

  it('knows a sentence for every kind the bell knows, and never shows a placeholder', () => {
    const view = readFileSync('src/features/notifications/domain/notificationView.ts', 'utf8');
    const types = [...view.slice(view.indexOf('const LOOKS'), view.indexOf('/** What the sentence')).matchAll(/^ {2}([a-z_]+): \{/gm)].map((m) => m[1]!);
    assert.ok(types.length > 50);
    for (const lang of ['tr', 'en', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th'] as const) for (const type of types) assert.ok(TEXTS[lang][type], `${lang}: ${type}`);
    assert.equal(sentence('no_such_type', {}, 'tr'), TEXTS.tr.unknown);
    assert.equal(sentence('no_such_type', {}, 'pt'), TEXTS.pt.unknown);
    assert.equal(sentence('no_such_type', {}, 'xx'), TEXTS.tr.unknown);
    assert.ok(!sentence('building_ok', { building_name: null }, 'en').includes('{{'));
    assert.ok(sentence('building_ok', { building_name: null }, 'en').includes(TEXTS.en.unnamed_building!));
  });

  it('carries the texts of the app (after a change: node tools/push/build-texts.mjs)', async () => {
    const { textsFile } = (await import('../../../../tools/push/build-texts.mjs' as string)) as { textsFile(): Promise<string> };
    assert.equal(readFileSync('supabase/functions/server-jobs/texts.ts', 'utf8'), await textsFile());
  });
});

describe('server-jobs: files and the caller', () => {
  it('deletes only from the two buckets of posts, once a day', async () => {
    const f = fake({
      push_receipts_due: () => ({ body: [] }), files_turn: () => ({ body: true }),
      files_lost: () => ({ body: [{ bucket: 'post-images', path: 'p/u/a.jpg' }, { bucket: 'avatars', path: 'u/a.jpg' }, { bucket: 'post-images', path: '../x' }] }),
      '/storage/v1/object/post-images': (b) => ({ body: b.prefixes }),
    });
    assert.deepEqual((await run('tidy', f.http)).body, { phones: 0, files: 1 });
    const removed = f.calls.filter((c) => c.at.startsWith('/storage'));
    assert.deepEqual(removed.map((c) => [c.method, c.at, c.body.prefixes]), [['DELETE', '/storage/v1/object/post-images', ['p/u/a.jpg']]]);
  });

  it('registers its own address and nothing the caller sends; refuses the rest', async () => {
    const f = fake({});
    assert.equal((await run('register', f.http)).status, 200);
    assert.deepEqual(f.calls.map((c) => c.body), [{ job_url: `${ENV.url}/functions/v1/server-jobs` }]);
    assert.equal((await run('drop', f.http)).status, 400);
    assert.equal((await handle(new Request('https://f/'), ENV, f.http)).status, 405);
    assert.equal((await run('push', (async () => new Response('{}', { status: 500 })) as typeof fetch)).status, 502);
  });
});
