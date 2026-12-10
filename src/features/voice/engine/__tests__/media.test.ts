import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nextCallState, mayPlaceCall, isFinished, type CallAction, type CallState } from '../call.ts';
import { MAX_RECONNECT_ATTEMPTS, canUseControls, initialConnection, reconnectDelayMs, reduceConnection, type Connection, type ConnectionEvent } from '../connection.ts';
import { grantFor, isMediaOpen, tokenDecision, validateTokenRequest, type MediaRole } from '../grants.ts';
import { mediaProvider, unavailableProvider } from '../provider.ts';

const UUID = '3f2b8c1e-5a47-4d0b-9e1a-0c7d2b6a1f90';

describe('who may listen, speak and show video', () => {
  const open = (role: MediaRole | null, over = {}) => grantFor({ isHost: false, role, participantStatus: 'going', eventStatus: 'live', ...over });
  it('audience only listens', () => assert.deepEqual(open('audience'), { canListen: true, canPublishAudio: false, canPublishVideo: false, canModerate: false }));
  it('speakers talk and show video, DJs only talk', () => {
    assert.ok(open('speaker').canPublishAudio && open('speaker').canPublishVideo);
    assert.ok(open('dj').canPublishAudio && !open('dj').canPublishVideo);
  });
  it('only moderators, co-hosts and the host moderate', () => {
    assert.deepEqual((['audience', 'speaker', 'dj', 'moderator', 'co_host'] as const).map((r) => open(r).canModerate), [false, false, false, true, true]);
    assert.ok(grantFor({ isHost: true, role: null, participantStatus: null, eventStatus: 'live' }).canModerate);
  });
  it('nobody gets anything outside a running event', () => {
    for (const s of ['draft', 'scheduled', 'preparing', 'ended', 'cancelled'] as const) {
      assert.equal(open('speaker', { eventStatus: s }).canListen, false, s);
      assert.equal(grantFor({ isHost: true, role: null, participantStatus: null, eventStatus: s }).canListen, false, `host ${s}`);
    }
    for (const s of ['live', 'paused', 'ending'] as const) assert.equal(isMediaOpen(s), true);
  });
  it('only people who are going, and nobody blocked', () => {
    for (const st of ['invited', 'declined', 'requested', 'waitlisted', 'removed', 'blocked', 'left', null] as const) assert.equal(open('speaker', { participantStatus: st }).canListen, false, String(st));
    assert.equal(open('speaker', { blocked: true }).canListen, false);
    assert.equal(grantFor({ isHost: true, role: null, participantStatus: null, eventStatus: 'live', blocked: true }).canListen, false);
    assert.equal(open(null).canListen, false);
  });
});

describe('the token request carries nothing the server should trust', () => {
  it('accepts only an event id', () => {
    assert.deepEqual(validateTokenRequest({ eventId: UUID }), { ok: true, value: { eventId: UUID } });
  });
  it('refuses extra fields, wrong types and malformed ids', () => {
    for (const bad of [null, undefined, 'x', [], {}, { eventId: 'nope' }, { eventId: 5 }, { eventId: UUID, role: 'host' }, { eventId: UUID, userId: 'x' }, { eventId: UUID, room: 'r' }, { roomId: UUID }]) {
      assert.deepEqual(validateTokenRequest(bad), { ok: false, reason: 'bad_request' }, JSON.stringify(bad));
    }
  });
  it('decides like the server must', () => {
    const base = { signedIn: true, exists: true, isHost: false, role: 'audience' as const, participantStatus: 'going' as const, eventStatus: 'live' as const };
    assert.equal(tokenDecision(base), null);
    assert.equal(tokenDecision({ ...base, signedIn: false }), 'not_signed_in');
    assert.equal(tokenDecision({ ...base, exists: false }), 'not_found');
    assert.equal(tokenDecision({ ...base, eventStatus: 'scheduled' }), 'event_not_live');
    assert.equal(tokenDecision({ ...base, participantStatus: 'removed' }), 'not_allowed');
    assert.equal(tokenDecision({ ...base, blocked: true }), 'not_allowed');
    assert.equal(tokenDecision({ ...base, isHost: true, participantStatus: null, role: null }), null);
  });
});

describe('connection state machine', () => {
  const run = (events: ConnectionEvent[], from: Connection = initialConnection) => events.reduce(reduceConnection, from);
  it('goes idle -> requesting -> connecting -> connected only in order', () => {
    assert.equal(run([{ type: 'join' }]).state, 'requestingToken');
    assert.equal(run([{ type: 'join' }, { type: 'tokenGranted' }]).state, 'connecting');
    assert.equal(run([{ type: 'join' }, { type: 'tokenGranted' }, { type: 'connected' }]).state, 'connected');
  });
  it('never becomes connected without the steps before it', () => {
    assert.equal(run([{ type: 'connected' }]).state, 'idle');
    assert.equal(run([{ type: 'join' }, { type: 'connected' }]).state, 'requestingToken');
    assert.equal(run([{ type: 'tokenGranted' }]).state, 'idle');
  });
  it('a denied token fails with a reason and can be retried', () => {
    const failed = run([{ type: 'join' }, { type: 'tokenDenied' }]);
    assert.deepEqual(failed, { state: 'failed', attempts: 0, reason: 'denied' });
    assert.equal(reduceConnection(failed, { type: 'join' }).state, 'requestingToken');
  });
  it('reconnects after a drop and gives up after the limit', () => {
    let c = run([{ type: 'join' }, { type: 'tokenGranted' }, { type: 'connected' }]);
    for (let i = 1; i <= MAX_RECONNECT_ATTEMPTS; i += 1) {
      c = reduceConnection(c, { type: 'dropped' });
      assert.deepEqual([c.state, c.attempts], ['reconnecting', i]);
    }
    c = reduceConnection(c, { type: 'dropped' });
    assert.deepEqual([c.state, c.reason], ['failed', 'network']);
    const ok = reduceConnection(run([{ type: 'join' }, { type: 'tokenGranted' }, { type: 'connected' }, { type: 'dropped' }]), { type: 'reconnected' });
    assert.deepEqual(ok, { state: 'connected', attempts: 0, reason: null });
  });
  it('leaving or being removed ends the session', () => {
    const up = run([{ type: 'join' }, { type: 'tokenGranted' }, { type: 'connected' }]);
    assert.equal(reduceConnection(up, { type: 'leave' }).state, 'disconnected');
    assert.equal(reduceConnection(up, { type: 'removedByHost' }).reason, 'removed');
    assert.equal(reduceConnection(initialConnection, { type: 'leave' }), initialConnection);
  });
  it('controls work only while connected', () => {
    assert.equal(canUseControls(initialConnection), false);
    assert.equal(canUseControls(run([{ type: 'join' }, { type: 'tokenGranted' }])), false);
    assert.equal(canUseControls(run([{ type: 'join' }, { type: 'tokenGranted' }, { type: 'connected' }])), true);
  });
  it('backs off exponentially, capped, with bounded jitter', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((a) => reconnectDelayMs(a, 0)), [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
    assert.ok(reconnectDelayMs(3, 0.999999) <= 5000);
    assert.equal(reconnectDelayMs(0, 0), 1000);
    assert.equal(reconnectDelayMs(2, -5), 2000);
  });
});

describe('1:1 call state machine', () => {
  it('follows the allowed moves', () => {
    assert.equal(nextCallState('ringing', 'accept', 'callee'), 'accepted');
    assert.equal(nextCallState('ringing', 'decline', 'callee'), 'declined');
    assert.equal(nextCallState('ringing', 'markBusy', 'callee'), 'busy');
    assert.equal(nextCallState('ringing', 'cancel', 'caller'), 'cancelled');
    assert.equal(nextCallState('ringing', 'timeout', 'caller'), 'missed');
    assert.equal(nextCallState('accepted', 'hangUp', 'caller'), 'ended');
    assert.equal(nextCallState('accepted', 'hangUp', 'callee'), 'ended');
  });
  it('refuses the wrong person and finished calls', () => {
    assert.equal(nextCallState('ringing', 'accept', 'caller'), null);
    assert.equal(nextCallState('ringing', 'cancel', 'callee'), null);
    const finished: CallState[] = ['declined', 'missed', 'cancelled', 'busy', 'ended'];
    const actions: CallAction[] = ['accept', 'decline', 'cancel', 'timeout', 'hangUp', 'markBusy'];
    for (const s of finished) for (const a of actions) for (const r of ['caller', 'callee'] as const) assert.equal(nextCallState(s, a, r), null, `${s} ${a} ${r}`);
    assert.equal(nextCallState('accepted', 'accept', 'callee'), null);
    assert.ok(finished.every(isFinished) && !isFinished('ringing') && !isFinished('accepted'));
  });
  it('calls need friends, no block, calls on, and a free line', () => {
    const ok = { areFriends: true, blockedEitherWay: false, calleeAcceptsCalls: true, callerInCall: false };
    assert.ok(mayPlaceCall(ok));
    for (const k of ['areFriends', 'calleeAcceptsCalls'] as const) assert.equal(mayPlaceCall({ ...ok, [k]: false }), false);
    for (const k of ['blockedEitherWay', 'callerInCall'] as const) assert.equal(mayPlaceCall({ ...ok, [k]: true }), false);
  });
});

describe('the only provider shipped is honest', () => {
  it('never connects and reports a failure', async () => {
    assert.equal(mediaProvider, unavailableProvider);
    assert.equal(mediaProvider.available, false);
    const seen: string[] = [];
    await mediaProvider.connect({ token: 't', url: 'wss://x', expiresAt: '' }, grantFor({ isHost: true, role: null, participantStatus: null, eventStatus: 'live' }), {
      onConnection: (c) => seen.push(c.state), onSpeaking: () => {}, onError: (e) => seen.push(e),
    });
    assert.deepEqual(seen, ['failed', 'device_unavailable']);
    assert.ok(!seen.includes('connected'));
  });
});
