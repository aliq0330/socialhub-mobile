import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPlayerState } from '../movement.ts';
import { PROTOCOL_VERSION, encodeMove, isEmotePacket, isMovePacket } from '../protocol.ts';
import { createBuiltInLayoutRegistry } from '../registry.ts';
import { MoveReceiver, MoveSender, moveIntervalForRoomSize } from '../sync.ts';

const layout = createBuiltInLayoutRegistry().get('park')!;
const me = createPlayerState('me', { x: 0, z: 0, rot: 0 });

describe('protocol', () => {
  it('encodes compactly with quantised numbers', () => {
    const p = encodeMove({ ...me, x: 1.23456, z: -2.98765, rot: 0.12345 }, 3, 7);
    assert.deepEqual([p.x, p.z, p.r, p.e, p.s, p.m], [1.23, -2.99, 0.12, 3, 7, 'i']);
    assert.ok(JSON.stringify(p).length < 100, JSON.stringify(p));
  });

  it('rejects malformed packets', () => {
    const good = encodeMove(me, 1, 1);
    assert.equal(isMovePacket(good), true);
    for (const bad of [null, 'x', 5, {}, { ...good, v: 99 }, { ...good, m: 'z' }, { ...good, x: '1' }, { ...good, e: 1.5 }, { ...good, k: 'x'.repeat(100) }]) assert.equal(isMovePacket(bad), false);
    assert.equal(isEmotePacket({ v: PROTOCOL_VERSION, u: 'a', e: 1, s: 1, a: 'wave' }), true);
    assert.equal(isEmotePacket({ v: PROTOCOL_VERSION, u: 'a', e: 1, s: 1, a: 'x'.repeat(50) }), false);
  });
});

describe('MoveSender', () => {
  it('throttles to the configured interval while moving (12.5 Hz default)', () => {
    const s = new MoveSender(1);
    let sent = 0;
    let x = 0;
    for (let t = 0; t < 1000; t += 16) {
      x += 0.05;
      if (s.poll(t, { ...me, x, movement: 'walk' })) sent += 1;
    }
    assert.ok(sent >= 11 && sent <= 14, `sent ${sent} in 1 s`);
  });

  it('stops sending when standing still, apart from a slow keep-alive', () => {
    const s = new MoveSender(1);
    let sent = 0;
    for (let t = 0; t < 5000; t += 16) if (s.poll(t, me)) sent += 1;
    assert.ok(sent <= 6, `sent ${sent} in 5 s idle`);
    assert.ok(sent >= 4, 'keep-alive');
  });

  it('sends immediately when the state changes (e.g. sitting) and when forced', () => {
    const s = new MoveSender(1);
    s.poll(0, me);
    assert.equal(s.poll(10, me), null);
    assert.ok(s.poll(100, { ...me, movement: 'sit', seatId: 'a1' }));
    assert.ok(s.poll(101, me, true));
  });

  it('numbers packets increasingly and restarts under a new epoch', () => {
    const s = new MoveSender(1);
    const a = s.poll(0, me)!;
    const b = s.poll(2000, me)!;
    assert.ok(b.s > a.s);
    s.newEpoch(2);
    const c = s.poll(2100, me)!;
    assert.deepEqual([c.e, c.s], [2, 1]);
  });

  it('interval is configurable but never below ~30 Hz', () => {
    const s = new MoveSender(1, { intervalMs: 200 });
    s.poll(0, me);
    assert.equal(s.poll(150, { ...me, x: 1 }), null);
    assert.ok(s.poll(210, { ...me, x: 1 }));
    s.setIntervalMs(1);
    assert.equal(s.options.intervalMs, 33);
  });
});

describe('MoveReceiver', () => {
  const known = () => true;
  const mk = (u: string, e: number, s: number, x = 0, z = 0) => ({ ...encodeMove({ ...createPlayerState(u, { x, z, rot: 0 }) }, e, s) });

  it('accepts a valid packet', () => {
    const r = new MoveReceiver(layout, 'me');
    const m = r.accept(mk('a', 1, 1, 2, 3), 0, known)!;
    assert.deepEqual([m.userId, m.state.x, m.state.z], ['a', 2, 3]);
  });

  it('drops stale and repeated sequence numbers (reordered / duplicated delivery)', () => {
    const r = new MoveReceiver(layout, 'me');
    assert.ok(r.accept(mk('a', 1, 5), 0, known));
    assert.equal(r.accept(mk('a', 1, 4), 10, known), null);
    assert.equal(r.accept(mk('a', 1, 5), 10, known), null);
    assert.ok(r.accept(mk('a', 1, 6), 100, known));
    assert.equal(r.dropped.stale_seq, 2);
  });

  it('drops packets from an older session epoch but accepts a newer one with lower seq', () => {
    const r = new MoveReceiver(layout, 'me');
    assert.ok(r.accept(mk('a', 2, 50), 0, known));
    assert.equal(r.accept(mk('a', 1, 99), 100, known), null);
    assert.equal(r.dropped.stale_epoch, 1);
    assert.ok(r.accept(mk('a', 3, 1, 1, 1), 200, known), 'rejoin under a higher epoch restarts numbering');
  });

  it('ignores its own echo, unknown players (ghosts after leaving) and malformed data', () => {
    const r = new MoveReceiver(layout, 'me');
    assert.equal(r.accept(mk('me', 1, 1), 0, known), null);
    assert.equal(r.accept(mk('ghost', 1, 1), 0, (id) => id !== 'ghost'), null);
    assert.equal(r.accept({ nonsense: true }, 0, known), null);
    assert.deepEqual([r.dropped.self, r.dropped.unknown_player, r.dropped.malformed], [1, 1, 1]);
  });

  it('rejects invalid movement data: out of bounds, NaN, teleport and speed hacks', () => {
    const r = new MoveReceiver(layout, 'me');
    assert.ok(r.accept(mk('a', 1, 1), 0, known));
    assert.equal(r.accept(mk('a', 1, 2, 5000, 0), 100, known), null);
    assert.equal(r.accept({ ...mk('a', 1, 3), x: NaN }, 100, known), null);
    assert.equal(r.accept(mk('a', 1, 4, 15, 0), 5000, known), null, 'teleport');
    assert.equal(r.accept(mk('a', 1, 5, 3, 0), 100, known), null, 'too fast for 100 ms');
    assert.ok(r.accept(mk('a', 1, 6, 0.4, 0), 200, known));
  });

  it('forgetting a player lets a rejoin start over', () => {
    const r = new MoveReceiver(layout, 'me');
    r.accept(mk('a', 5, 100), 0, known);
    r.forget('a');
    assert.ok(r.accept(mk('a', 1, 1), 10, known));
  });
});

describe('moveIntervalForRoomSize', () => {
  it('keeps 12.5 Hz (80 ms) for every room up to 25 players', () => {
    for (const n of [1, 2, 10, 25]) assert.equal(moveIntervalForRoomSize(n), 80);
  });

  it('slows big rooms down, in steps', () => {
    assert.equal(moveIntervalForRoomSize(26), 100);
    assert.equal(moveIntervalForRoomSize(40), 100);
    assert.equal(moveIntervalForRoomSize(41), 125);
    assert.equal(moveIntervalForRoomSize(50), 125);
  });

  it('never goes below the 33 ms floor of MoveSender.setIntervalMs, and never speeds up with size', () => {
    let last = 0;
    for (let n = 1; n <= 60; n += 1) {
      const ms = moveIntervalForRoomSize(n);
      assert.ok(ms >= 33 && ms >= last, `size ${n}`);
      last = ms;
    }
  });
});
