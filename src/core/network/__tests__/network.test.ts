import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  FAILURES_TO_OFFLINE,
  PROBE_MAX_MS,
  initialConnectivity,
  offlineSeconds,
  onNetworkFailure,
  onSuccess,
  onSystemOffline,
  onWake,
  probeDelay,
} from '../connectivity.ts';
import { MAX_QUERY_RETRIES, RETRY_MAX_MS, isTransientError, retryDelay, shouldRetryQuery } from '../retryPolicy.ts';

describe('connectivity', () => {
  it('one failure does not show the offline notice, two do', () => {
    let s = onSuccess(initialConnectivity(0), 0);
    s = onNetworkFailure(s, 10);
    assert.equal(s.status, 'online');
    assert.equal(s.nextProbeAt, null);
    s = onNetworkFailure(s, 20);
    assert.equal(FAILURES_TO_OFFLINE, 2);
    assert.equal(s.status, 'offline');
    assert.equal(s.since, 20);
    assert.equal(s.nextProbeAt, 20 + probeDelay(1));
  });
  it('probes back off exponentially up to a cap', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 9].map((n) => probeDelay(n)), [2000, 4000, 8000, 16000, 30000, PROBE_MAX_MS]);
    assert.ok(probeDelay(1, 0.99) <= 2500);
    let s = onSystemOffline(initialConnectivity(0), 0);
    const first = s.nextProbeAt!;
    s = onNetworkFailure(s, 100);
    assert.ok(s.nextProbeAt! - 100 > first - 0);
  });
  it('the OS saying offline is immediate; success brings it back and reports the duration', () => {
    const online = onSuccess(initialConnectivity(0), 0);
    const off = onSystemOffline(online, 1000);
    assert.equal(off.status, 'offline');
    const back = onSuccess(off, 61_000);
    assert.equal(back.status, 'online');
    assert.equal(back.failures, 0);
    assert.equal(offlineSeconds(off, back, 61_000), 60);
    assert.equal(offlineSeconds(online, back, 61_000), null);
  });
  it('waking while offline probes at once; waking while online changes nothing', () => {
    const off = onSystemOffline(initialConnectivity(0), 0);
    assert.equal(onWake(off, 500).nextProbeAt, 500);
    const on = onSuccess(initialConnectivity(0), 0);
    assert.equal(onWake(on, 500), on);
    assert.equal(onSuccess(on, 10), on);
  });
});

describe('query retry policy', () => {
  it('retries only what another try can fix', () => {
    assert.ok(isTransientError(new TypeError('Network request failed')));
    assert.ok(isTransientError({ code: 'network', message: 'x' }));
    assert.ok(isTransientError({ status: 503 }));
    assert.ok(isTransientError({ status: 408 }));
    assert.ok(!isTransientError({ code: 'forbidden', message: 'no' }));
    assert.ok(!isTransientError({ code: 'rate_limited', message: 'slow down' }));
    assert.ok(!isTransientError({ status: 404 }));
    assert.ok(!isTransientError(null));
  });
  it('stops after the limit', () => {
    const net = { code: 'network' };
    assert.ok(shouldRetryQuery(0, net));
    assert.ok(!shouldRetryQuery(MAX_QUERY_RETRIES, net));
    assert.ok(!shouldRetryQuery(0, { code: 'not_found' }));
  });
  it('backs off with a cap', () => {
    assert.deepEqual([0, 1, 2, 3].map((a) => retryDelay(a)), [1000, 2000, 4000, 8000]);
    assert.equal(retryDelay(10), RETRY_MAX_MS);
    assert.ok(retryDelay(0, 0.99) < 1300);
  });
});
