import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MockAccountDeletionService, SupabaseAccountDeletionService, deletionErrorCode } from '../services/accountDeletion.ts';

type Invoke = (name: string, opts: { body: unknown }) => Promise<{ data: unknown; error: unknown }>;
const client = (invoke: Invoke, calls: unknown[] = []) =>
  ({ functions: { invoke: (n: string, o: { body: unknown }) => (calls.push([n, o]), invoke(n, o)) } }) as never;
const httpError = (body: unknown) => ({ name: 'FunctionsHttpError', context: { json: async () => body } });

describe('account deletion (client)', () => {
  it('maps the function answer to the codes the screen knows', () => {
    assert.equal(deletionErrorCode({ error: 'confirm_mismatch' }, false), 'confirm_mismatch');
    assert.equal(deletionErrorCode({ error: 'invalid_input' }, false), 'confirm_mismatch');
    assert.equal(deletionErrorCode({ error: 'rate_limited' }, false), 'rate_limited');
    assert.equal(deletionErrorCode({ error: 'deletion_failed', reason: 'storage_failed' }, false), 'deletion_failed');
    assert.equal(deletionErrorCode(null, true), 'network');
  });
  it('calls the Edge Function with the trimmed username and reports success only on {ok:true}', async () => {
    const calls: unknown[] = [];
    const s = new SupabaseAccountDeletionService(client(async () => ({ data: { ok: true, files_removed: 2 }, error: null }), calls));
    assert.deepEqual(await s.deleteAccount('  alex '), { ok: true, value: true });
    assert.deepEqual(calls[0], ['account-delete', { body: { confirm: 'alex' } }]);
    const odd = new SupabaseAccountDeletionService(client(async () => ({ data: {}, error: null })));
    const r = await odd.deleteAccount('alex');
    assert.equal(r.ok, false);
  });
  it('reads the error code from the function response', async () => {
    const s = new SupabaseAccountDeletionService(client(async () => ({ data: null, error: httpError({ error: 'confirm_mismatch' }) })));
    const r = await s.deleteAccount('wrong');
    assert.ok(!r.ok && r.error.code === 'confirm_mismatch');
  });
  it('treats a fetch failure as network', async () => {
    const s = new SupabaseAccountDeletionService(client(async () => ({ data: null, error: { name: 'FunctionsFetchError', message: 'Failed to send a request' } })));
    const r = await s.deleteAccount('alex');
    assert.ok(!r.ok && r.error.code === 'network');
    const thrown = new SupabaseAccountDeletionService(client(async () => Promise.reject(new TypeError('Network request failed'))));
    const r2 = await thrown.deleteAccount('alex');
    assert.ok(!r2.ok && r2.error.code === 'network');
  });
  it('checks the password with Supabase Auth before anything is deleted', async () => {
    const tries: unknown[] = [];
    const authClient = (error: unknown) =>
      ({ auth: { getUser: async () => ({ data: { user: { email: 'a@x.co' } } }), signInWithPassword: async (c: unknown) => (tries.push(c), { error }) } }) as never;
    assert.deepEqual(await new SupabaseAccountDeletionService(authClient(null)).verifyPassword('pw-123456'), { ok: true, value: true });
    assert.deepEqual(tries[0], { email: 'a@x.co', password: 'pw-123456' });
    const bad = await new SupabaseAccountDeletionService(authClient({ status: 400, message: 'Invalid login credentials' })).verifyPassword('no');
    assert.ok(!bad.ok && bad.error.code === 'wrong_password');
    const slow = await new SupabaseAccountDeletionService(authClient({ status: 429, message: 'rate limit' })).verifyPassword('no');
    assert.ok(!slow.ok && slow.error.code === 'rate_limited');
  });
  it('demo mode refuses', async () => {
    const r = await new MockAccountDeletionService().deleteAccount();
    assert.ok(!r.ok && r.error.code === 'demo_unavailable');
  });
});
