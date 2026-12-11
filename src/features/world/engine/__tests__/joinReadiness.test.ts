import assert from 'node:assert/strict';
import { test } from 'node:test';

import { JOIN_MAX_WAIT_MS, joinReady } from '../joinReadiness.ts';

test('a cold start waits while the account is still loading', () => {
  assert.equal(joinReady('loading', false, 0), false);
});

test('signed in but the current-user record is not filled yet: still waits (the world would use the demo backend)', () => {
  assert.equal(joinReady('signedIn', false, 100), false);
});

test('signed in and live: joins', () => {
  assert.equal(joinReady('signedIn', true, 0), true);
});

test('signed out, demo and error states do not wait', () => {
  for (const s of ['signedOut', 'demo', 'error', 'recovery']) assert.equal(joinReady(s, false, 0), true, s);
});

test('never waits longer than the maximum, so an account that does not resolve cannot leave the screen loading', () => {
  assert.equal(joinReady('loading', false, JOIN_MAX_WAIT_MS), true);
  assert.equal(joinReady('signedIn', false, JOIN_MAX_WAIT_MS), true);
});
