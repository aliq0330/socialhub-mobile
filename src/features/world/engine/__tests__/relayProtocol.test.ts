import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_FRAME_BYTES, frame, isRoomId, presenceOf, readClientFrame, readRelayFrame, tokenFromProtocols, userIdOfToken } from '../relayProtocol.ts';

const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'bbbbbbbb-0000-4000-8000-000000000002';
const move = (u: string) => ({ v: 1, u, e: 1, s: 2, x: 1.5, z: -2, r: 0, m: 'w' });
const token = (claims: object) => `eyJh.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;

describe('room relay protocol', () => {
  it('takes a move or an emote only in the sender’s own name', () => {
    assert.equal(readClientFrame(frame('m', move(ME)), ME)?.kind, 'm');
    assert.equal(readClientFrame(frame('m', move(OTHER)), ME), null);
    assert.equal(readClientFrame(frame('e', { v: 1, u: ME, e: 1, s: 1, a: 'wave' }), ME)?.kind, 'e');
    assert.equal(readClientFrame(frame('e', { v: 1, u: OTHER, e: 1, s: 1, a: 'wave' }), ME), null);
  });

  it('refuses nonsense, unknown kinds and long frames', () => {
    for (const bad of ['', 'x', '{}', '["m"]', '["z",1]', '["m",{"u":"' + ME + '"}]']) assert.equal(readClientFrame(bad, ME), null, bad);
    assert.equal(readClientFrame(frame('m', { ...move(ME), k: 'x', pad: 'y'.repeat(MAX_FRAME_BYTES) }), ME), null);
  });

  it('knows the control events and nothing else', () => {
    for (const ok of [{ type: 'kicked', userId: OTHER }, { type: 'room_closed' }, { type: 'message_removed', id: '12' }, { type: 'home', what: 'plan' }])
      assert.equal(readClientFrame(frame('c', ok), ME)?.kind, 'c', ok.type);
    for (const bad of [{ type: 'kicked' }, { type: 'home', what: 'all' }, { type: 'admin' }]) assert.equal(readClientFrame(frame('c', bad), ME), null);
  });

  it('reads the token out of the offered protocols only', () => {
    const t = token({ sub: ME });
    assert.equal(tokenFromProtocols(`sh1, ${t}`), t);
    assert.equal(tokenFromProtocols(t), null);
    assert.equal(tokenFromProtocols('sh1'), null);
    assert.equal(tokenFromProtocols('sh1, not-a-token'), null);
    assert.equal(tokenFromProtocols(null), null);
    assert.equal(userIdOfToken(t), ME);
    assert.equal(userIdOfToken(token({ role: 'anon' })), null);
    assert.equal(userIdOfToken('a.b.c'), null);
  });

  it('accepts only room ids', () => {
    assert.ok(isRoomId(ME));
    assert.ok(!isRoomId('../secret'));
  });

  it('gives one presence entry per person, with the newest session', () => {
    const p = presenceOf([
      { u: ME, e: 3, j: 30 },
      { u: ME, e: 5, j: 50 },
      { u: OTHER, e: 1, j: 10 },
      { u: ME, e: 4, j: 40 },
    ]);
    assert.deepEqual(p, [
      { userId: ME, epoch: 5, joinedAt: 50 },
      { userId: OTHER, epoch: 1, joinedAt: 10 },
    ]);
  });

  it('lists somebody who is away once, and as present when another device is still here', () => {
    const away = [{ u: ME, e: 3, j: 30 }, { u: OTHER, e: 2, j: 20 }];
    assert.deepEqual(presenceOf([{ u: ME, e: 4, j: 40 }], away), [
      { userId: ME, epoch: 4, joinedAt: 40 },
      { userId: OTHER, epoch: 2, joinedAt: 20, away: true },
    ]);
  });

  it('accepts "going away" only in the sender\'s own name', () => {
    const packet = { v: 1, u: ME, e: 1, s: 1, x: 0, z: 0, r: 0, m: 'i' as const };
    assert.deepEqual(readClientFrame(frame('w', packet), ME), { kind: 'w', packet });
    assert.equal(readClientFrame(frame('w', packet), OTHER), null);
    assert.equal(readClientFrame(frame('w', { x: 1 }), ME), null);
  });

  it('reads what the relay sends and drops broken presence entries', () => {
    assert.deepEqual(readRelayFrame(frame('p', [{ userId: ME, epoch: 1, joinedAt: 2 }, { userId: 7 }])), { kind: 'p', members: [{ userId: ME, epoch: 1, joinedAt: 2 }] });
    assert.equal(readRelayFrame('pong'), null);
    assert.equal(readRelayFrame(frame('a', 'x')), null);
  });
});
