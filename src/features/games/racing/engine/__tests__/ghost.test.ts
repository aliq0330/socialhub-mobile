import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeGhost, encodeGhost, GHOST_DELAY_S, ghostCars, GhostTrack, livePlace, type GhostCar, type GhostPose } from '../ghost.ts';
import { VEHICLES } from '../vehicles.ts';

const CAR = VEHICLES[0]!.id;
const pose = (t: number, over: Partial<GhostPose> = {}): GhostPose => ({ t, x: 30 * t, y: 0, z: 0, heading: 0, vx: 30, vz: 0, d: 30 * t, lap: 1, ...over });

describe('racing ghosts', () => {
  it('encode/decode round-trips a pose with rounded numbers', () => {
    const pk = encodeGhost('u1', CAR, 3, 'driving', pose(1.23456, { x: 10.123456, heading: 7 }));
    const back = decodeGhost(JSON.parse(JSON.stringify(pk)), ['u1']);
    assert.ok(back);
    assert.equal(back.user, 'u1');
    assert.equal(back.vehicleId, CAR);
    assert.equal(back.paint, 3);
    assert.equal(back.pose.t, 1.235);
    assert.equal(back.pose.x, 10.12);
    assert.ok(Math.abs(back.pose.heading) <= Math.PI + 1e-3, 'heading is wrapped');
  });

  it('drops packets from strangers, unknown cars and out-of-range numbers', () => {
    const good = encodeGhost('u1', CAR, 1, 'driving', pose(2));
    assert.equal(decodeGhost(good, ['u2']), null, 'sender not in the room');
    assert.equal(decodeGhost({ ...good, c: 'tank' }, ['u1']), null);
    assert.equal(decodeGhost({ ...good, p: 1.5 }, ['u1']), null);
    assert.equal(decodeGhost({ ...good, s: 'flying' }, ['u1']), null);
    assert.equal(decodeGhost({ ...good, q: good.q.slice(0, 8) }, ['u1']), null);
    for (let i = 0; i < 9; i++) {
      const q = [...good.q];
      q[i] = Number.NaN;
      assert.equal(decodeGhost({ ...good, q }, ['u1']), null, `NaN at ${i}`);
      q[i] = 1e7;
      assert.equal(decodeGhost({ ...good, q }, ['u1']), null, `huge at ${i}`);
    }
    assert.equal(decodeGhost(null, ['u1']), null);
    assert.equal(decodeGhost('x', ['u1']), null);
  });

  it('interpolates through the poses exactly and smoothly', () => {
    const tr = new GhostTrack();
    for (let k = 0; k <= 5; k++) tr.add(pose(k * 0.2), CAR, 0, 'driving');
    assert.deepEqual(tr.at(0.4)?.x, 12);
    // A straight constant-speed car stays on the line between the samples (Hermite with the right velocities is exact here).
    for (let t = 0; t <= 1; t += 0.01) assert.ok(Math.abs(tr.at(t)!.x - 30 * t) < 1e-9, `t=${t}`);
    // Curved motion: no jumps between consecutive frames.
    const c = new GhostTrack();
    for (let k = 0; k <= 10; k++) {
      const a = k * 0.2;
      c.add({ t: a, x: 50 * Math.cos(a), y: 0, z: 50 * Math.sin(a), heading: a, vx: -50 * Math.sin(a), vz: 50 * Math.cos(a), d: 50 * a, lap: 1 }, CAR, 0, 'driving');
    }
    let prev = c.at(0)!;
    for (let t = 1 / 60; t <= 2; t += 1 / 60) {
      const p = c.at(t)!;
      const step = Math.hypot(p.x - prev.x, p.z - prev.z);
      assert.ok(step < 50 / 60 * 1.1, `smooth at t=${t.toFixed(3)} (${step})`);
      assert.ok(Math.abs(Math.hypot(p.x, p.z) - 50) < 0.1, 'stays on the circle');
      prev = p;
    }
  });

  it('ignores late packets, holds the ends and crosses long gaps in a straight line', () => {
    const tr = new GhostTrack();
    tr.add(pose(1), CAR, 0, 'driving');
    tr.add(pose(1.2), CAR, 0, 'driving');
    tr.add(pose(1.1, { x: 999 }), CAR, 0, 'driving');
    assert.equal(tr.latest()?.t, 1.2);
    assert.equal(tr.at(0)?.t, 1, 'before the first pose: held');
    assert.equal(tr.at(5)?.x, 36 + 30 * 0.25, 'after the last pose: a short glide, then stop');
    // A respawn 200 m back: no wild curve, a straight line.
    tr.add(pose(1.4, { x: -164, vx: 0 }), CAR, 0, 'driving');
    const mid = tr.at(1.3)!;
    assert.ok(Math.abs(mid.x - (36 - 164) / 2) < 1e-9);
    for (let k = 0; k < 40; k++) tr.add(pose(2 + k * 0.2), CAR, 0, 'driving');
    assert.equal(tr.at(0)?.t, 2 + 16 * 0.2, 'only the last 24 poses are kept');
  });

  it('draws every ghost a little in the past and ranks me by distance', () => {
    const tracks = new Map<string, GhostTrack>();
    const a = new GhostTrack();
    for (let k = 0; k <= 10; k++) a.add(pose(k * 0.2), CAR, 2, 'driving');
    tracks.set('a', a);
    const cars = ghostCars(tracks, 1.5);
    assert.equal(cars.length, 1);
    assert.ok(Math.abs(cars[0]!.x - 30 * (1.5 - GHOST_DELAY_S)) < 1e-9);
    assert.equal(cars[0]!.paint, 2);
    assert.ok(Math.abs(cars[0]!.speed - 30) < 1e-9);
    const g = (id: string, d: number, status: GhostCar['status']): GhostCar => ({ id, vehicleId: CAR, paint: 0, status, x: 0, y: 0, z: 0, heading: 0, speed: 0, d, lap: 1 });
    const ghosts = [g('a', 100, 'driving'), g('b', 300, 'driving'), g('c', 2000, 'finished'), g('d', 900, 'out')];
    assert.equal(livePlace(200, false, ghosts), 3, 'behind b and the finisher; the one who left does not count');
    assert.equal(livePlace(500, false, ghosts), 2);
    assert.equal(livePlace(2000, true, ghosts), 2);
    // A ghost drawn just behind me but driving faster is really already ahead (it is drawn in the past).
    assert.equal(livePlace(110, false, [{ ...g('e', 100, 'driving'), speed: 40 }]), 2);
    assert.equal(livePlace(130, false, [{ ...g('e', 100, 'driving'), speed: 40 }]), 1);
  });
});
