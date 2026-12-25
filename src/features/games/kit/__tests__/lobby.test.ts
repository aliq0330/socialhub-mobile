import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { starshipHall } from '../../games/starship/lobby/plan.ts';
import { apart, BODY, EMOTES, GESTURES, Other, REST_MS, SEND_MS, SPEED, Speaker, encodeLobby, readLobby, settle, spotOf, walk, type LobbyPlan, type Pose } from '../lobby/walk.ts';

const PLANS: Record<string, LobbyPlan> = { starship: starshipHall };
const free = (p: { x: number; z: number }, plan: LobbyPlan): boolean => { const q = { x: p.x, z: p.z }; settle(q, plan); return Math.hypot(q.x - p.x, q.z - p.z) < 0.005; }; // half a centimetre: a corner between two things is left step by step
const ME = 'me';
const at = (x: number, z: number, more: Partial<Pose> = {}): Pose => ({ x, z, r: 0, v: 0, e: -1, ...more });

for (const [id, plan] of Object.entries(PLANS)) {
  describe(`lobby of ${id}`, () => {
    it('has a free place for eight, apart from each other', () => {
      assert.equal(plan.spots.length, 8);
      plan.spots.forEach((s, i) => {
        assert.ok(free(s, plan), `spot ${i}`);
        plan.spots.forEach((o, j) => { if (j > i) assert.ok(Math.hypot(s.x - o.x, s.z - o.z) > 1.1, `${i} and ${j}`); });
      });
    });
    it('can be walked from every place to every other, never through a thing', () => {
      const N = 0.25;
      const key = (x: number, z: number) => `${Math.round(x / N)},${Math.round(z / N)}`;
      const seen = new Set<string>();
      const first = plan.spots[0]!;
      const queue: [number, number][] = [[Math.round(first.x / N) * N, Math.round(first.z / N) * N]];
      while (queue.length) {
        const [x, z] = queue.pop()!;
        if (seen.has(key(x, z)) || !free({ x, z }, plan)) continue;
        seen.add(key(x, z));
        queue.push([x + N, z], [x - N, z], [x, z + N], [x, z - N]);
      }
      for (const s of plan.spots) assert.ok([-N, 0, N].some((a) => [-N, 0, N].some((b) => seen.has(key(s.x + a, s.z + b)))));
      for (let a = 0; a < 32; a += 1) {
        const p = spotOf(plan, a);
        for (let i = 0; i < 300; i += 1) { walk(p, Math.sin(a / 5), Math.cos(a / 5), 1 / 30, plan); assert.ok(free(p, plan), `direction ${a}`); }
        assert.ok(p.x >= BODY && p.x <= plan.w - BODY && p.z >= BODY && p.z <= plan.h - BODY);
      }
    });
  });
}

describe('walking in a lobby', () => {
  const plan: LobbyPlan = { w: 20, h: 20, rounds: [], blocks: [], spots: [{ x: 10, z: 10 }] };
  it('is as fast as the stick is pushed and stops when it is let go', () => {
    const p = spotOf(plan, 0);
    for (let i = 0; i < 30; i += 1) walk(p, 1, 0, 1 / 30, plan);
    assert.ok(Math.abs(p.v - SPEED) < 0.05);
    assert.ok(Math.abs(p.r - Math.PI / 2) < 1e-6);
    for (let i = 0; i < 30; i += 1) walk(p, 0, 0, 1 / 30, plan);
    assert.equal(p.v, 0);
  });
  it('keeps two people out of each other, softly', () => {
    const p = at(10, 10);
    apart(p, [at(10, 10)], 1 / 30, plan);
    assert.ok(p.x > 10 && p.x < 10.1);
    for (let i = 0; i < 60; i += 1) apart(p, [at(10, 10)], 1 / 30, plan);
    assert.ok(Math.abs(Math.hypot(p.x - 10, p.z - 10) - 2 * BODY) < 1e-6);
  });
  it('ends an emote', () => { const p = at(10, 10, { e: 3 }); walk(p, 0, 0, 0.03, plan); assert.equal(p.e, 3); walk(p, 0, 1, 0.03, plan); assert.equal(p.e, -1); });
});

describe('what travels between the phones of a lobby', () => {
  const plan = starshipHall;
  const known = (u: string) => u === ME;
  it('arrives as it was sent', () => {
    const got = readLobby(JSON.parse(JSON.stringify(encodeLobby(ME, at(6.5, 5, { r: 1.5, v: 2, e: 4 }), { h: 1 }))), known, plan);
    assert.deepEqual(got, { u: ME, pose: { x: 6.5, z: 5, r: 1.5, v: 2, e: 4 }, hello: true, said: false });
  });
  it('is small', () => assert.ok(JSON.stringify(['x', encodeLobby('a'.repeat(36), at(12.34, 8.76, { r: -3.14, v: 3.33, e: 11 }), { h: 1, c: 1 })]).length < 120));
  it('drops strangers and nonsense, and puts nobody into a wall', () => {
    for (const bad of [null, 1, {}, { u: 'x', q: [1, 1, 0, 0, -1] }, { u: ME, q: [1, 1, 0, 0] }, { u: ME, q: [1, 1, 0, 0, EMOTES.length] }, { u: ME, q: [1, 1, 99, 0, -1] }, { u: ME, q: [Number.NaN, 1, 0, 0, -1] }, { u: ME, q: ['1', 1, 0, 0, -1] }]) assert.equal(readLobby(bad, known, plan), null);
    const got = readLobby({ u: ME, q: [500, -500, 0, 99, -1] }, known, plan)!;
    assert.ok(free(got.pose, plan) && got.pose.v <= SPEED);
  });
  it('speaks often while walking, at once when something changes, rarely while standing', () => {
    const s = new Speaker();
    const count = (p: Pose, from: number, ms: number) => { let n = 0; for (let k = 0; k < ms; k += 16) if (s.due(p, from + k)) n += 1; return n; };
    assert.equal(count(at(1, 1), 0, REST_MS), 1);
    assert.ok(Math.abs(count(at(1, 1, { v: 2 }), 10_000, 2000) - 2000 / SEND_MS) <= 2);
    assert.equal(count(at(1, 1), 20_000, 1000), 1, 'where one stopped');
    assert.equal(count(at(1, 1, { e: 2 }), 22_000, 1000), 1, 'an emote');
    s.again();
    assert.equal(count(at(1, 1, { e: 2 }), 24_000, 1000), 1, 'somebody came');
  });
});

describe('somebody else in a lobby', () => {
  const plan: LobbyPlan = { w: 20, h: 20, rounds: [], blocks: [], spots: [{ x: 2, z: 10 }] };
  it('follows without jumps and ends where the phone said', () => {
    const o = new Other(at(2, 10));
    const real = at(2, 10);
    let [last, most] = [2, 0];
    for (let i = 0; i < 120; i += 1) {
      walk(real, i < 60 ? 1 : 0, 0, 1 / 30, plan);
      if (i % 4 === 0) o.hear({ ...real });
      const s = o.step(1 / 30, plan);
      most = Math.max(most, Math.abs(s.x - last)); last = s.x;
    }
    assert.ok(most < (SPEED * 1.4) / 30, `${most}`);
    assert.ok(Math.abs(o.shown.x - real.x) < 0.06);
    assert.equal(o.shown.v, 0);
  });
  it('does not run on when the line is lost', () => { const o = new Other(at(2, 10)); o.hear(at(2, 10, { r: Math.PI / 2, v: SPEED })); for (let i = 0; i < 300; i += 1) o.step(1 / 30, plan); assert.ok(o.shown.x < 2 + SPEED * 0.31); });
  it('ends a gesture by itself, a dance goes on', () => {
    for (const [e, after] of [[0, -1], [GESTURES, GESTURES]] as const) { const o = new Other(at(2, 10)); o.hear(at(2, 10, { e })); assert.equal(o.step(0.03, plan).e, e); for (let i = 0; i < 130; i += 1) o.step(1 / 30, plan); assert.equal(o.shown.e, after); }
  });
});
