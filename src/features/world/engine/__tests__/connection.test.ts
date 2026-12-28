import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ConnectionManager, type ConnectionEffect } from '../connection.ts';

const types = (fx: ConnectionEffect[]) => fx.map((f) => f.type);
const mk = () => new ConnectionManager({ random: () => 0.5, baseDelayMs: 500, maxDelayMs: 4000, maxAttempts: 3, leaseMs: 75_000, marginMs: 10_000 });

describe('connection state machine', () => {
  it('idle → connecting → connected starts the heartbeat and resyncs', () => {
    const c = mk();
    assert.deepEqual(c.dispatch({ type: 'connect', now: 0 }), [{ type: 'open', rejoin: false }]);
    assert.equal(c.phase, 'connecting');
    assert.deepEqual(types(c.dispatch({ type: 'transport_up', now: 1 })), ['cancel_retry', 'start_heartbeat', 'resync']);
    assert.equal(c.isLive, true);
  });

  it('a dropped socket reconnects with exponential backoff and gives up after maxAttempts', () => {
    const c = mk();
    c.dispatch({ type: 'connect', now: 0 });
    c.dispatch({ type: 'transport_up', now: 1 });
    const down = c.dispatch({ type: 'transport_down', now: 2 });
    assert.equal(c.phase, 'reconnecting');
    assert.deepEqual(down, [{ type: 'schedule_retry', delayMs: 500 }]);
    const r2 = c.dispatch({ type: 'retry_timer', now: 600 });
    assert.deepEqual(r2[1], { type: 'schedule_retry', delayMs: 1000 });
    const r3 = c.dispatch({ type: 'retry_timer', now: 1600 });
    assert.deepEqual(r3[1], { type: 'schedule_retry', delayMs: 2000 });
    const giveUp = c.dispatch({ type: 'retry_timer', now: 4000 });
    assert.equal(c.phase, 'offline');
    assert.deepEqual(types(giveUp), ['stop_heartbeat', 'close']);
    // Manual retry restarts, and rejoins since we were gone a while.
    assert.deepEqual(c.dispatch({ type: 'manual_retry', now: 5000 }), [{ type: 'cancel_retry' }, { type: 'open', rejoin: true }]);
  });

  it('backoff is capped and jittered within ±25 %', () => {
    const lo = new ConnectionManager({ random: () => 0, baseDelayMs: 1000, maxDelayMs: 8000 });
    const hi = new ConnectionManager({ random: () => 1, baseDelayMs: 1000, maxDelayMs: 8000 });
    assert.equal(lo.delayFor(1), 750);
    assert.equal(hi.delayFor(1), 1250);
    assert.equal(lo.delayFor(20), 6000);
  });

  it('a successful reconnect resets the attempt counter', () => {
    const c = mk();
    c.dispatch({ type: 'connect', now: 0 });
    c.dispatch({ type: 'transport_up', now: 1 });
    c.dispatch({ type: 'transport_down', now: 2 });
    c.dispatch({ type: 'retry_timer', now: 3 });
    c.dispatch({ type: 'transport_up', now: 4 });
    assert.equal(c.attempts, 0);
    assert.equal(c.phase, 'connected');
  });

  it('losing the network goes offline immediately; regaining it reconnects', () => {
    const c = mk();
    c.dispatch({ type: 'connect', now: 0 });
    c.dispatch({ type: 'transport_up', now: 1 });
    assert.deepEqual(types(c.dispatch({ type: 'network_offline', now: 2 })), ['cancel_retry', 'close']);
    assert.equal(c.publicState, 'offline');
    assert.deepEqual(c.dispatch({ type: 'network_online', now: 3 }), [{ type: 'cancel_retry' }, { type: 'open', rejoin: false }]);
    assert.equal(c.publicState, 'reconnecting');
  });

  it('background suspends everything; a short absence resumes, a long one rejoins the room', () => {
    const c = mk();
    c.dispatch({ type: 'connect', now: 0 });
    c.dispatch({ type: 'transport_up', now: 1 });
    assert.deepEqual(types(c.dispatch({ type: 'background', now: 1000 })), ['cancel_retry', 'stop_heartbeat', 'close']);
    assert.equal(c.phase, 'suspended');
    assert.equal(c.publicState, 'reconnecting', 'leaving the app is not being offline');
    assert.equal(c.isLive, false);
    assert.deepEqual(c.dispatch({ type: 'foreground', now: 20_000 }), [{ type: 'cancel_retry' }, { type: 'open', rejoin: false }]);

    c.dispatch({ type: 'transport_up', now: 20_100 });
    c.dispatch({ type: 'background', now: 30_000 });
    assert.deepEqual(c.dispatch({ type: 'foreground', now: 30_000 + 70_000 }), [{ type: 'cancel_retry' }, { type: 'open', rejoin: true }]);
  });

  it('network events while suspended do not reopen the socket', () => {
    const c = mk();
    c.dispatch({ type: 'connect', now: 0 });
    c.dispatch({ type: 'background', now: 1 });
    assert.deepEqual(c.dispatch({ type: 'network_online', now: 2 }), []);
    assert.deepEqual(c.dispatch({ type: 'network_offline', now: 3 }), []);
    assert.equal(c.phase, 'suspended');
  });

  it('terminal events end the session for good and ignore everything after', () => {
    for (const reason of ['kicked', 'room_closed', 'replaced', 'banned', 'removed', 'left'] as const) {
      const c = mk();
      c.dispatch({ type: 'connect', now: 0 });
      c.dispatch({ type: 'transport_up', now: 1 });
      const fx = c.dispatch({ type: 'end', reason, now: 2 });
      assert.ok(types(fx).includes('ended'));
      assert.equal(c.endReason, reason);
      assert.deepEqual(c.dispatch({ type: 'transport_up', now: 3 }), []);
      assert.deepEqual(c.dispatch({ type: 'foreground', now: 4 }), []);
      assert.deepEqual(c.dispatch({ type: 'retry_timer', now: 5 }), []);
    }
  });

  it('ignores events that make no sense in the current phase', () => {
    const c = mk();
    assert.deepEqual(c.dispatch({ type: 'transport_up', now: 0 }), []);
    assert.deepEqual(c.dispatch({ type: 'retry_timer', now: 0 }), []);
    assert.deepEqual(c.dispatch({ type: 'foreground', now: 0 }), []);
    c.dispatch({ type: 'connect', now: 0 });
    assert.deepEqual(c.dispatch({ type: 'connect', now: 1 }), []);
  });
});
