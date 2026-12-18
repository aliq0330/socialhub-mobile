import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PRODUCTION_PROJECT_REF, projectRefOf, resolveAppEnv, validateEnvironment, type EnvResolution } from '../appEnv.ts';

const PROD_URL = `https://${PRODUCTION_PROJECT_REF}.supabase.co`;
const OTHER_URL = 'https://pdpbrxwvgbejshnalryq.supabase.co';
const ok = (url: string) => ({ configured: true as const, url, anonKey: 'sb_publishable_x' });
const codes = (r: EnvResolution, supabase: Parameters<typeof validateEnvironment>[0]['supabase'], url: string) =>
  validateEnvironment({ resolution: r, supabase, supabaseUrl: url }).map((i) => `${i.severity}:${i.code}`);

describe('resolveAppEnv', () => {
  it('takes an explicit value, case and spaces ignored', () => {
    assert.deepEqual(resolveAppEnv(' Staging ', false), { env: 'staging', explicit: true });
    assert.deepEqual(resolveAppEnv('production', true), { env: 'production', explicit: true });
  });
  it('infers development on a dev server and production elsewhere', () => {
    assert.deepEqual(resolveAppEnv('', true), { env: 'development', explicit: false });
    assert.deepEqual(resolveAppEnv('prod', false), { env: 'production', explicit: false });
  });
});

describe('validateEnvironment', () => {
  const prod = { env: 'production', explicit: true } as const;
  const staging = { env: 'staging', explicit: true } as const;
  const dev = { env: 'development', explicit: false } as const;

  it('a correct production build has no issues', () => {
    assert.deepEqual(codes(prod, ok(PROD_URL), PROD_URL), []);
  });
  it('a refused secret key is always an error', () => {
    assert.ok(codes(dev, { configured: false, reason: 'secret-key-rejected' }, PROD_URL).includes('error:secret_key'));
  });
  it('a missing backend is an error in production and a warning in development', () => {
    assert.deepEqual(codes(prod, { configured: false, reason: 'missing' }, ''), ['error:backend_missing']);
    assert.deepEqual(codes(dev, { configured: false, reason: 'missing' }, ''), ['warning:backend_missing']);
  });
  it('refuses http and local addresses outside development', () => {
    assert.ok(codes(prod, ok('http://example.com'), 'http://example.com').includes('error:insecure_url'));
    assert.ok(codes(staging, ok('http://192.168.1.5:54321'), 'http://192.168.1.5:54321').includes('error:local_backend'));
    assert.deepEqual(codes(dev, ok('http://127.0.0.1:54321'), 'http://127.0.0.1:54321'), []);
  });
  it('warns when staging uses production or production uses another project', () => {
    assert.deepEqual(codes(staging, ok(PROD_URL), PROD_URL), ['warning:staging_uses_production']);
    assert.deepEqual(codes(prod, ok(OTHER_URL), OTHER_URL), ['warning:production_other_project']);
    assert.deepEqual(codes(staging, ok(OTHER_URL), OTHER_URL), []);
  });
  it('warns when a release build did not say which environment it is', () => {
    assert.deepEqual(codes({ env: 'production', explicit: false }, ok(PROD_URL), PROD_URL), ['warning:env_unset']);
  });
  it('reads project refs only from supabase.co addresses', () => {
    assert.equal(projectRefOf(PROD_URL + '/'), PRODUCTION_PROJECT_REF);
    assert.equal(projectRefOf('https://example.com'), null);
  });
});
