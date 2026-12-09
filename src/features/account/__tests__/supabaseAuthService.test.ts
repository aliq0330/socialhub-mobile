import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapAuthError, mapDbError } from '../errors.ts';
import { MockAuthService } from '../services/mock/mockAuthService.ts';
import { SupabaseAuthService, toAuthEvent, toAuthSession, type AuthClient } from '../services/supabase/supabaseAuthService.ts';
import { setActiveLanguage } from '../../../core/i18n/translate.ts';

// These tests assert the English wording; the Turkish wording is covered in src/core/i18n/__tests__.
setActiveLanguage('en');

type Resp = { data: Record<string, unknown>; error: Record<string, unknown> | null };
const rawSession = { access_token: 'secret-token', refresh_token: 'secret-refresh', expires_at: 4_000_000_000, user: { id: 'u1', email: 'a@example.com', email_confirmed_at: '2026-01-01' } };

function makeClient(overrides: Record<string, (...args: never[]) => Promise<Resp>> = {}) {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const wrap = (method: string, fallback: Resp) => (...args: unknown[]) => {
    calls.push({ method, args });
    const handler = overrides[method] as ((...a: unknown[]) => Promise<Resp>) | undefined;
    return handler ? handler(...args) : Promise.resolve(fallback);
  };
  const listeners: Array<(event: string, session: unknown) => void> = [];
  let unsubscribed = 0;
  const client = {
    auth: {
      signUp: wrap('signUp', { data: { user: { id: 'u1', identities: [{}] }, session: null }, error: null }),
      signInWithPassword: wrap('signInWithPassword', { data: { session: rawSession, user: rawSession.user }, error: null }),
      signOut: wrap('signOut', { data: {}, error: null }),
      resend: wrap('resend', { data: {}, error: null }),
      resetPasswordForEmail: wrap('resetPasswordForEmail', { data: {}, error: null }),
      exchangeCodeForSession: wrap('exchangeCodeForSession', { data: { session: rawSession }, error: null }),
      updateUser: wrap('updateUser', { data: {}, error: null }),
      refreshSession: wrap('refreshSession', { data: { session: rawSession }, error: null }),
      getSession: wrap('getSession', { data: { session: rawSession }, error: null }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        listeners.push(cb);
        return { data: { subscription: { unsubscribe: () => { unsubscribed += 1; } } } };
      },
    },
  };
  return { client: client as unknown as AuthClient, calls, listeners, unsubscribed: () => unsubscribed };
}

const service = (client: AuthClient) => new SupabaseAuthService(client, { redirectTo: () => 'socialhub://auth-callback' });
const input = { email: ' New@Example.com ', password: 'Passw0rd1', username: 'newbie' };

describe('sign up', () => {
  it('sends username in metadata, the redirect URL, and reports that verification is needed', async () => {
    const { client, calls } = makeClient();
    const result = await service(client).signUp(input);
    assert.deepEqual(result.ok && result.value, { needsEmailVerification: true, session: null });
    const args = calls[0]?.args[0] as { email: string; options: { emailRedirectTo: string; data: Record<string, string> } };
    assert.equal(args.email, 'New@Example.com');
    assert.equal(args.options.emailRedirectTo, 'socialhub://auth-callback');
    assert.equal(args.options.data.username, 'newbie');
  });

  it('returns a session without verification when the project auto-confirms', async () => {
    const { client } = makeClient({ signUp: () => Promise.resolve({ data: { user: { id: 'u1', identities: [{}] }, session: rawSession }, error: null }) });
    const result = await service(client).signUp(input);
    assert.equal(result.ok && result.value.needsEmailVerification, false);
    assert.equal(result.ok && result.value.session?.user.id, 'u1');
  });

  it('detects an already registered email (user with no identities)', async () => {
    const { client } = makeClient({ signUp: () => Promise.resolve({ data: { user: { id: 'x', identities: [] }, session: null }, error: null }) });
    const result = await service(client).signUp(input);
    assert.equal(!result.ok && result.error.code, 'email_taken');
  });

  it('maps a weak password, the built-in-SMTP restriction and rate limits', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ name: 'AuthWeakPasswordError', code: 'weak_password', status: 422, message: 'x', weak_password: { reasons: ['length'] } }, 'weak_password'],
      [{ name: 'AuthApiError', code: 'email_address_not_authorized', status: 400, message: 'x' }, 'email_not_allowed'],
      [{ name: 'AuthApiError', code: 'over_email_send_rate_limit', status: 429, message: 'x' }, 'rate_limited'],
    ];
    for (const [error, code] of cases) {
      const { client } = makeClient({ signUp: () => Promise.resolve({ data: {}, error }) });
      const result = await service(client).signUp(input);
      assert.equal(!result.ok && result.error.code, code);
    }
  });
});

describe('sign in', () => {
  it('returns a session without exposing tokens', async () => {
    const { client } = makeClient();
    const result = await service(client).signIn({ email: 'a@example.com', password: 'Passw0rd1' });
    assert.equal(result.ok && result.value.user.id, 'u1');
    assert.ok(!JSON.stringify(result).includes('secret-token'));
    assert.ok(!JSON.stringify(result).includes('secret-refresh'));
  });

  it('wrong password -> invalid_credentials with a friendly message', async () => {
    const { client } = makeClient({ signInWithPassword: () => Promise.resolve({ data: {}, error: { name: 'AuthApiError', code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' } }) });
    const result = await service(client).signIn({ email: 'a@example.com', password: 'bad' });
    assert.equal(!result.ok && result.error.code, 'invalid_credentials');
    assert.equal(!result.ok && result.error.message, 'Incorrect email or password.');
  });

  it('unverified email -> email_not_confirmed', async () => {
    const { client } = makeClient({ signInWithPassword: () => Promise.resolve({ data: {}, error: { name: 'AuthApiError', code: 'email_not_confirmed', status: 400, message: 'x' } }) });
    const result = await service(client).signIn({ email: 'a@example.com', password: 'Passw0rd1' });
    assert.equal(!result.ok && result.error.code, 'email_not_confirmed');
  });

  it('no internet -> network error, whether returned or thrown', async () => {
    const returned = makeClient({ signInWithPassword: () => Promise.resolve({ data: {}, error: { name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' } }) });
    const thrown = makeClient({ signInWithPassword: () => Promise.reject(new TypeError('Network request failed')) });
    for (const { client } of [returned, thrown]) {
      const result = await service(client).signIn({ email: 'a@example.com', password: 'Passw0rd1' });
      assert.equal(!result.ok && result.error.code, 'network');
    }
  });
});

describe('session, sign out and refresh', () => {
  it('reads the stored session', async () => {
    const { client } = makeClient();
    const result = await service(client).getSession();
    assert.equal(result.ok && result.value?.user.email, 'a@example.com');
  });

  it('reports no session as null, not an error', async () => {
    const { client } = makeClient({ getSession: () => Promise.resolve({ data: { session: null }, error: null }) });
    const result = await service(client).getSession();
    assert.deepEqual(result, { ok: true, value: null });
  });

  it('signs out locally only', async () => {
    const { client, calls } = makeClient();
    await service(client).signOut();
    assert.deepEqual(calls[0]?.args[0], { scope: 'local' });
  });

  it('refreshes the session, and reports an expired refresh token', async () => {
    const ok = await service(makeClient().client).refreshSession();
    assert.equal(ok.ok, true);
    const { client } = makeClient({ refreshSession: () => Promise.resolve({ data: { session: null }, error: { name: 'AuthApiError', code: 'refresh_token_not_found', status: 400, message: 'x' } }) });
    const bad = await service(client).refreshSession();
    assert.equal(!bad.ok && bad.error.code, 'session_expired');
  });

  it('forwards auth events with the session mapped, and unsubscribes', () => {
    const { client, listeners, unsubscribed } = makeClient();
    const seen: Array<[string, string | null]> = [];
    const off = service(client).onAuthStateChange((event, session) => seen.push([event, session?.user.id ?? null]));
    listeners[0]?.('SIGNED_IN', rawSession);
    listeners[0]?.('MFA_CHALLENGE_VERIFIED', rawSession);
    listeners[0]?.('SIGNED_OUT', null);
    assert.deepEqual(seen, [['SIGNED_IN', 'u1'], ['USER_UPDATED', 'u1'], ['SIGNED_OUT', null]]);
    off();
    assert.equal(unsubscribed(), 1);
  });
});

describe('email verification, password reset', () => {
  it('resends the verification email with the redirect URL', async () => {
    const { client, calls } = makeClient();
    const result = await service(client).resendVerification(' a@example.com ');
    assert.equal(result.ok, true);
    const args = calls[0]?.args[0] as { type: string; email: string; options: { emailRedirectTo: string } };
    assert.deepEqual([args.type, args.email, args.options.emailRedirectTo], ['signup', 'a@example.com', 'socialhub://auth-callback']);
  });

  it('requests a password reset with the redirect URL', async () => {
    const { client, calls } = makeClient();
    const result = await service(client).requestPasswordReset('a@example.com');
    assert.equal(result.ok, true);
    assert.deepEqual(calls[0]?.args, ['a@example.com', { redirectTo: 'socialhub://auth-callback' }]);
  });

  it('exchanges the code from an email link; a reused code reports an invalid link', async () => {
    assert.equal((await service(makeClient().client).exchangeCodeForSession('c')).ok, true);
    const { client } = makeClient({ exchangeCodeForSession: () => Promise.resolve({ data: { session: null }, error: { name: 'AuthApiError', code: 'flow_state_not_found', status: 404, message: 'x' } }) });
    const bad = await service(client).exchangeCodeForSession('c');
    assert.equal(!bad.ok && bad.error.code, 'link_invalid');
  });

  it('updates the password and reports a reused password', async () => {
    assert.equal((await service(makeClient().client).updatePassword('NewPassw0rd')).ok, true);
    const { client } = makeClient({ updateUser: () => Promise.resolve({ data: {}, error: { name: 'AuthApiError', code: 'same_password', status: 422, message: 'x' } }) });
    const bad = await service(client).updatePassword('NewPassw0rd');
    assert.equal(!bad.ok && bad.error.code, 'same_password');
  });
});

describe('Google and Apple', () => {
  it('are prepared but clearly not configured', async () => {
    for (const provider of ['google', 'apple'] as const) {
      const result = await service(makeClient().client).signInWithProvider(provider);
      assert.equal(!result.ok && result.error.code, 'provider_not_configured');
    }
  });
});

describe('Supabase not configured (mock auth service)', () => {
  it('cannot sign up, sign in or reset: nothing pretends to succeed', async () => {
    const mock = new MockAuthService();
    assert.equal(mock.source, 'mock');
    assert.deepEqual(await mock.getSession(), { ok: true, value: null });
    const results = [
      await mock.signUp({ email: 'a@b.co', password: 'Passw0rd1', username: 'abc' }),
      await mock.signIn({ email: 'a@b.co', password: 'Passw0rd1' }),
      await mock.requestPasswordReset('a@b.co'),
      await mock.resendVerification('a@b.co'),
      await mock.exchangeCodeForSession('x'),
      await mock.updatePassword('Passw0rd1'),
    ];
    for (const r of results) assert.equal(!r.ok && r.error.code, 'backend_not_configured');
  });
});

describe('mappers', () => {
  it('toAuthSession drops tokens and keeps identity', () => {
    const mapped = toAuthSession(rawSession as never);
    assert.deepEqual(mapped, { user: { id: 'u1', email: 'a@example.com', emailConfirmed: true }, expiresAt: 4_000_000_000 });
    assert.equal(toAuthSession(null), null);
  });
  it('toAuthEvent keeps known events and folds unknown ones', () => {
    assert.equal(toAuthEvent('PASSWORD_RECOVERY'), 'PASSWORD_RECOVERY');
    assert.equal(toAuthEvent('MFA_CHALLENGE_VERIFIED'), 'USER_UPDATED');
  });
  it('mapAuthError falls back safely and never leaks raw messages', () => {
    const mapped = mapAuthError({ name: 'AuthApiError', code: 'something_new', message: 'internal stack trace here' });
    assert.equal(mapped.code, 'unknown');
    assert.ok(!mapped.message.includes('stack trace'));
    assert.equal(mapAuthError(new TypeError('Failed to fetch')).code, 'network');
  });
  it('mapDbError recognises the common Postgres outcomes', () => {
    assert.equal(mapDbError({ code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_key"' }).code, 'username_taken');
    assert.equal(mapDbError({ code: '23514', message: 'violates check constraint "profiles_avatar_url_owned"' }).code, 'invalid_image');
    assert.equal(mapDbError({ code: '42501', message: 'permission denied' }).code, 'forbidden');
    assert.equal(mapDbError({ message: 'TypeError: Network request failed', code: '' }).code, 'network');
  });
});
