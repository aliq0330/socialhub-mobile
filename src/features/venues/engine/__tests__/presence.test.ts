import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PresenceTracker } from '../venue-presence/index.ts';
import { testRuntime } from './helpers.ts';

describe('presence', () => {
  it('tracks users per room and goes idle then disconnected without heartbeats', () => {
    const rt = testRuntime();
    const tracker = new PresenceTracker(rt, { idleAfterMs: 1000, disconnectAfterMs: 3000 });
    tracker.track('r1', 'a');
    tracker.track('r1', 'b');
    tracker.track('r2', 'a');
    assert.equal(tracker.list('r1').length, 2);

    rt.advance(1500);
    tracker.heartbeat('r1', 'b');
    assert.deepEqual(tracker.sweep().map((c) => `${c.roomId}:${c.userId}:${c.to}`).sort(), ['r1:a:idle', 'r2:a:idle']);
    assert.equal(tracker.get('r1', 'b')?.status, 'active');

    rt.advance(2000);
    const changes = tracker.sweep();
    assert.ok(changes.some((c) => c.userId === 'a' && c.roomId === 'r1' && c.to === 'disconnected'));
    assert.equal(tracker.get('r1', 'b')?.status, 'idle');
  });

  it('heartbeat revives idle users but reports unknown ones', () => {
    const rt = testRuntime();
    const tracker = new PresenceTracker(rt, { idleAfterMs: 1000, disconnectAfterMs: 5000 });
    tracker.track('r', 'a');
    rt.advance(1200);
    tracker.sweep();
    assert.equal(tracker.get('r', 'a')?.status, 'idle');
    assert.equal(tracker.heartbeat('r', 'a'), true);
    assert.equal(tracker.get('r', 'a')?.status, 'active');
    assert.equal(tracker.heartbeat('r', 'ghost'), false);
  });

  it('keeps "away" until the user returns, but still disconnects eventually', () => {
    const rt = testRuntime();
    const tracker = new PresenceTracker(rt, { idleAfterMs: 1000, disconnectAfterMs: 4000 });
    tracker.track('r', 'a');
    tracker.setAway('r', 'a', true);
    rt.advance(2000);
    assert.deepEqual(tracker.sweep(), []);
    assert.equal(tracker.get('r', 'a')?.status, 'away');
    rt.advance(2500);
    assert.equal(tracker.sweep()[0]?.to, 'disconnected');
  });

  it('untracks and records zones', () => {
    const tracker = new PresenceTracker(testRuntime());
    tracker.track('r', 'a', 'stage');
    tracker.setZone('r', 'a', 'floor');
    assert.equal(tracker.get('r', 'a')?.zoneId, 'floor');
    tracker.untrack('r', 'a');
    assert.equal(tracker.get('r', 'a'), undefined);
  });
});
