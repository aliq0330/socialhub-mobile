import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { INDUSTRIAL_DISTRICT } from '../map.ts';
import { newMoveState, quantizeMove, stepMove, type MoveLimits, type MoveState } from '../movement.ts';
import { INTERP_TICKS, MAX_INTERP_TICKS, Predictor, ServerClock } from '../netclient.ts';
import type { MeState } from '../protocol.ts';

const boxes = INDUSTRIAL_DISTRICT.boxes;
const spawn = { ...INDUSTRIAL_DISTRICT.spawns.attackers[0]!, y: 0 };
const limits = { weaponSpeed: 1, frozen: false } satisfies MoveLimits;
const cmd = (seq: number) => ({ seq, mx: 0, mz: 1, yaw: 0, pitch: 0, b: 0 }) as unknown as Parameters<Predictor['apply']>[0];
const wire = (s: MoveState) => ({ mv: [s.x, s.y, s.z, s.vx, s.vy, s.vz, s.onGround ? 1 : 0, s.crouch, s.air] }) as unknown as MeState;

describe('own movement between two steps', () => {
  const pred = new Predictor();
  pred.reset(spawn.x, spawn.y, spawn.z, 0);
  const server = newMoveState(spawn.x, spawn.y, spawn.z, 0);

  it('is drawn evenly: 60 pictures of 30 steps, none standing still', () => {
    const zs: number[] = [];
    for (let i = 1; i <= 40; i++) {
      pred.hold();
      pred.apply(cmd(i), boxes, limits);
      for (const part of [0, 0.5]) zs.push(pred.at(part).z);
    }
    const steps = zs.slice(41).map((z, i) => Math.abs(z - zs[i + 40]!));
    assert.ok(Math.min(...steps) > 0.03, `${Math.min(...steps)}`);
    assert.ok(Math.max(...steps) < Math.min(...steps) * 1.2, `${Math.min(...steps)}..${Math.max(...steps)}`);
  });

  it('a snapshot that agrees changes nothing, one that does not moves nothing visibly at once', () => {
    for (let i = 1; i <= 20; i++) { stepMove(server, cmd(i), boxes, limits); quantizeMove(server); }
    const before = pred.at(0.4);
    pred.reconcile(20, wire(server), boxes, limits);
    assert.equal(pred.pendingCount(), 20);
    assert.deepEqual(pred.at(0.4), before);
    assert.equal(pred.corrections, 0);
    // Pushed 10 cm aside on the server: the end is right, the picture glides there.
    for (let i = 21; i <= 25; i++) { stepMove(server, cmd(i), boxes, limits); quantizeMove(server); }
    const pushed = { ...server, x: server.x + 0.1 };
    const seen = pred.at(0.4);
    pred.reconcile(25, wire(pushed), boxes, limits);
    assert.equal(pred.corrections, 1);
    const now = pred.at(0.4);
    assert.ok(Math.hypot(now.x - seen.x, now.y - seen.y, now.z - seen.z) < 0.002);
    for (let i = 0; i < 60; i++) pred.decay(1 / 60);
    assert.ok(Math.abs(pred.at(1).x - pred.state.x) < 0.002);
    // The corrected steps are the known ones from now on.
    for (let i = 26; i <= 30; i++) { stepMove(pushed, cmd(i), boxes, limits); quantizeMove(pushed); }
    pred.reconcile(30, wire(pushed), boxes, limits);
    assert.equal(pred.corrections, 1);
  });

  it('a step without a command stands still, a new round starts at its place at once', () => {
    pred.hold();
    assert.equal(pred.at(0).z, pred.at(1).z);
    pred.reconcile(40, wire(newMoveState(spawn.x + 20, spawn.y, spawn.z, 0)), boxes, limits);
    assert.equal(pred.at(0).x, spawn.x + 20);
  });
});

describe('the server clock', () => {
  /** Snapshots 30 a second, late by `late(i)` ms; answers the largest jerk (ticks) of the time the others are drawn at, and the delay at the end. */
  const listen = (late: (i: number) => number, seconds = 12) => {
    const clock = new ServerClock();
    const come = Array.from({ length: seconds * 30 }, (_, i) => ({ tick: i, at: 1000 + (i * 1000) / 30 + 60 + late(i) }));
    let jerk = 0;
    let last: number | null = null;
    let stood = 0;
    let newest = -1;
    for (let t = 1100; t < 1000 + seconds * 1000; t += 1000 / 60) {
      while (come.length && come[0]!.at <= t) { const c = come.shift()!; newest = c.tick; clock.onSnapshot(c.tick, c.at); }
      if (!clock.ready()) continue;
      const now = clock.tick(t) - clock.delay();
      if (last !== null && t > 3000) { jerk = Math.max(jerk, Math.abs(now - last - 0.5)); if (now > newest) stood++; }
      last = now;
    }
    return { jerk, delay: clock.delay(), stood };
  };
  it('runs evenly, also on an uneven connection', () => {
    const even = listen(() => 0);
    assert.ok(even.jerk < 0.02 && Math.abs(even.delay - INTERP_TICKS) < 0.01);
    // Every third snapshot 90 ms late, sent on in one go.
    const uneven = listen((i) => (i % 9 < 3 ? 90 : 0));
    assert.ok(uneven.jerk < 0.12, `${uneven.jerk}`);
    assert.ok(uneven.delay > INTERP_TICKS && uneven.delay <= MAX_INTERP_TICKS, `${uneven.delay}`);
    assert.equal(uneven.stood, 0);
  });
});
