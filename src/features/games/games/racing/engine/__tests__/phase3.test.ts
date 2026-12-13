import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { autopilot } from '../autopilot.ts';
import { AWAY_AFTER_TICKS, AWAY_STEPS_PER_FRAME, ClockFollower, PLAY_STEPS_PER_FRAME, RECLOCK_S, stepPlan, targetTick } from '../clock.ts';
import { COUNTDOWN_SECONDS, PHYSICS_HZ } from '../config.ts';
import { GhostTrack, ghostCars, type GhostCar } from '../ghost.ts';
import { NO_INPUT, type CarInput } from '../input.ts';
import { createRace, stepRace } from '../race.ts';
import { parseSavedRace, replayInto, SAVED_RACE_VERSION } from '../resume.ts';
import { liveOrder, livePosition, type LiveDriver } from '../standings.ts';
import { createTapeRecorder } from '../tape.ts';
import { ghostSettings, verifyRun } from '../verify.ts';
import { drive, ENTRY, SETTINGS } from './support.ts';

const quiet: CarInput = { steer: 0, throttle: 0, brake: 0, nitro: false, drift: false, respawn: false };

describe('racing clock: the phone follows the server clock', () => {
  it('target step: the countdown starts at step 0, the green light is goTick', () => {
    const go = COUNTDOWN_SECONDS * PHYSICS_HZ;
    assert.equal(targetTick(-COUNTDOWN_SECONDS, go), 0);
    assert.equal(targetTick(-10, go), 0);
    assert.equal(targetTick(0, go), go);
    assert.equal(targetTick(2.5, go), go + 150);
  });

  it('a normal frame plays the missing steps with the controls, at most PLAY_STEPS_PER_FRAME', () => {
    assert.deepEqual(stepPlan(100, 100), { away: 0, play: 0 });
    assert.deepEqual(stepPlan(100, 90), { away: 0, play: 0 });
    assert.deepEqual(stepPlan(100, 101), { away: 0, play: 1 });
    assert.deepEqual(stepPlan(100, 104), { away: 0, play: 4 });
    assert.deepEqual(stepPlan(100, 100 + AWAY_AFTER_TICKS), { away: 0, play: PLAY_STEPS_PER_FRAME });
  });

  it('far behind (the app was in the background): the gap is away time, then one frame of play', () => {
    const p = stepPlan(0, 20 * PHYSICS_HZ);
    assert.deepEqual(p, { away: 20 * PHYSICS_HZ - PLAY_STEPS_PER_FRAME, play: PLAY_STEPS_PER_FRAME });
    const long = stepPlan(0, 120 * PHYSICS_HZ);
    assert.equal(long.away, AWAY_STEPS_PER_FRAME);
    assert.equal(long.play, PLAY_STEPS_PER_FRAME);
  });

  it('a slow phone stays within a second of the clock; a two-minute absence is caught up within a few frames', () => {
    // 7 frames a second for 30 s: the phone needs ~8.6 steps a frame but plays at most 8.
    let tick = 0;
    let wall = 0;
    for (let f = 0; f < 7 * 30; f++) {
      wall += 1000 / 7;
      const target = targetTick(wall / 1000 - COUNTDOWN_SECONDS, COUNTDOWN_SECONDS * PHYSICS_HZ);
      const p = stepPlan(tick, target);
      tick += p.away + p.play;
      assert.ok(target - tick <= AWAY_AFTER_TICKS + PLAY_STEPS_PER_FRAME, `behind ${target - tick}`);
    }
    // Back from 2 minutes in the background at 60 frames a second.
    const target0 = tick + 120 * PHYSICS_HZ;
    let frames = 0;
    while (target0 + frames - tick > AWAY_AFTER_TICKS && frames < 20) {
      const p = stepPlan(tick, target0 + frames);
      tick += p.away + p.play;
      frames++;
    }
    assert.ok(frames <= 5, `caught up in ${frames} frames`);
  });

  it('ClockFollower: smooth on the wall clock, ignores small offset changes, jumps on big ones', () => {
    const c = new ClockFollower();
    assert.equal(c.read(null, 1000), null);
    assert.equal(c.read(-3, 1000), -3);
    assert.equal(c.read(-2.2, 2000), -2); // 0.2 s off: ignored
    assert.equal(c.read(null, 2500), -1.5); // room clock unknown for a moment: keep running
    assert.equal(c.read(-0.5 + RECLOCK_S + 0.1, 3000), -0.5 + RECLOCK_S + 0.1); // more than RECLOCK_S: jump
    assert.equal(c.read(10, 2000), 10); // the wall clock went back: re-anchor
  });
});

describe('racing resume: the saved tape gives back the same car and the same tape', () => {
  function partial(ticks: number) {
    const race = createRace(ghostSettings(SETTINGS), [{ id: 'me', vehicleId: ENTRY.vehicleId, paint: ENTRY.paint, slot: ENTRY.slot }], COUNTDOWN_SECONDS);
    const car = race.cars[0]!;
    const rec = createTapeRecorder();
    for (let t = 1; t <= ticks; t++) {
      const i = race.phase === 'countdown' ? quiet : autopilot(car.state, race.track, { speedFactor: 0.95 });
      stepRace(race, { me: rec.input(i) });
      rec.after(car.state);
    }
    return { race, car, rec };
  }

  it('replaying the first 20 s rebuilds the exact car state and the exact tape', () => {
    const a = partial(20 * PHYSICS_HZ);
    const race = createRace(ghostSettings(SETTINGS), [{ id: 'me', vehicleId: ENTRY.vehicleId, paint: ENTRY.paint, slot: ENTRY.slot }], COUNTDOWN_SECONDS);
    const rec = createTapeRecorder();
    assert.ok(replayInto(race, 'me', rec, a.rec.tape()));
    assert.equal(race.tick, a.race.tick);
    assert.deepEqual(race.cars[0]!.state, a.car.state);
    assert.deepEqual(race.cars[0]!.progress, a.car.progress);
    assert.deepEqual(rec.tape(), a.rec.tape());
  });

  it('a resumed race, away time and all, still verifies as one run', () => {
    const a = partial(25 * PHYSICS_HZ);
    const race = createRace(ghostSettings(SETTINGS), [{ id: 'me', vehicleId: ENTRY.vehicleId, paint: ENTRY.paint, slot: ENTRY.slot }], COUNTDOWN_SECONDS);
    const car = race.cars[0]!;
    const rec = createTapeRecorder();
    assert.ok(replayInto(race, 'me', rec, a.rec.tape()));
    // 6 s away (brake held), then the autopilot drives on to the line.
    for (let k = 0; k < 6 * PHYSICS_HZ; k++) {
      stepRace(race, { me: rec.input({ ...NO_INPUT, brake: 1 }) });
      rec.after(car.state);
    }
    for (let k = 0; k < 400 * PHYSICS_HZ && car.progress.finishTick === null; k++) {
      stepRace(race, { me: rec.input(autopilot(car.state, race.track, { speedFactor: 0.95 })) });
      rec.after(car.state);
    }
    assert.notEqual(car.progress.finishTick, null);
    const out = verifyRun(SETTINGS, ENTRY, rec.tape());
    assert.ok(out.ok, JSON.stringify(out));
    const straight = drive();
    assert.ok(out.result.timeMs! > straight.result.timeMs! + 4000, 'the away time shows in the time');
  });

  it('refuses a tape that does not decode or a race that already ran', () => {
    const a = partial(PHYSICS_HZ);
    const race = createRace(ghostSettings(SETTINGS), [{ id: 'me', vehicleId: ENTRY.vehicleId, paint: ENTRY.paint, slot: ENTRY.slot }], COUNTDOWN_SECONDS);
    assert.equal(replayInto(race, 'me', createTapeRecorder(), { ...a.rec.tape(), ticks: 5 }), false);
    stepRace(race, { me: quiet });
    assert.equal(replayInto(race, 'me', createTapeRecorder(), a.rec.tape()), false);
  });

  it('a saved race is only resumed in the same session, by the same driver, on the same slot', () => {
    const tape = partial(10).rec.tape();
    const saved = JSON.stringify({ v: SAVED_RACE_VERSION, session: 's1', user: 'u1', slot: 2, vehicleId: 'aurora_gt', paint: 1, tape });
    const want = { session: 's1', user: 'u1', slot: 2 };
    assert.ok(parseSavedRace(saved, want));
    assert.equal(parseSavedRace(saved, { ...want, session: 's2' }), null);
    assert.equal(parseSavedRace(saved, { ...want, user: 'u2' }), null);
    assert.equal(parseSavedRace(saved, { ...want, slot: 1 }), null);
    assert.equal(parseSavedRace('{not json', want), null);
    assert.equal(parseSavedRace(null, want), null);
    assert.equal(parseSavedRace(JSON.stringify({ v: 0, session: 's1', user: 'u1', slot: 2, vehicleId: 'x', paint: 0, tape }), want), null);
    assert.equal(parseSavedRace(JSON.stringify({ v: SAVED_RACE_VERSION, session: 's1', user: 'u1', slot: 2, vehicleId: 'x', paint: 0, tape: { inputs: 1 } }), want), null);
  });
});

describe('racing live order', () => {
  const ghost = (id: string, d: number, extra: Partial<GhostCar> = {}): GhostCar => ({
    id, vehicleId: 'aurora_gt', paint: 0, status: 'driving', x: 0, y: 0, z: 0, heading: 0, speed: 50, d, lap: 1, age: 0.2, ...extra,
  });
  const drv = (id: string, slot: number, extra: Partial<LiveDriver> = {}): LiveDriver => ({
    id, slot, status: 'racing', timeMs: null, driftScore: null, place: null, crossedMs: null, ...extra,
  });
  const me = { id: 'me', distance: 1000, lap: 2, crossedMs: null, out: false };

  it('verified finishers, then crossed, then by distance, then out', () => {
    const drivers = [drv('me', 0), drv('a', 1, { status: 'finished', timeMs: 70000 }), drv('b', 2, { crossedMs: 72000 }), drv('c', 3), drv('d', 4, { status: 'dnf' }), drv('e', 5)];
    const rows = liveOrder(drivers, me, [ghost('c', 1100), ghost('e', 900), ghost('b', 3000, { status: 'finished' })], false);
    assert.deepEqual(rows.map((r) => [r.id, r.state]), [['a', 'finished'], ['b', 'crossed'], ['c', 'driving'], ['me', 'driving'], ['e', 'driving'], ['d', 'out']]);
    assert.deepEqual(livePosition(rows, 'me'), { position: 4, total: 6 });
    assert.equal(rows.find((r) => r.id === 'c')!.lap, 1);
    assert.equal(rows.find((r) => r.id === 'me')!.lap, 2);
  });

  it('a fresh ghost is carried forward by its speed, a quiet one is not', () => {
    const drivers = [drv('me', 0), drv('a', 1)];
    // a is drawn 20 m behind me but moving at 50 m/s (drawn ~0.48 s in the past): really ahead.
    assert.equal(liveOrder(drivers, me, [ghost('a', 980)], false)[0]!.id, 'a');
    // the same ghost silent for 5 s (lost connection): it stays where it was seen.
    assert.equal(liveOrder(drivers, me, [ghost('a', 980, { age: 5 })], false)[0]!.id, 'me');
  });

  it('my own crossing counts at once; a driver never heard from is last among the drivers, by slot', () => {
    const drivers = [drv('a', 1), drv('me', 0), drv('b', 2), drv('c', 3)];
    const rows = liveOrder(drivers, { ...me, crossedMs: 65000 }, [ghost('a', 5000, { status: 'finished' })], false);
    assert.deepEqual(rows.map((r) => r.id), ['me', 'a', 'b', 'c']);
    assert.deepEqual(rows.map((r) => r.state), ['crossed', 'crossed', 'driving', 'driving']);
  });

  it('crossed drivers in crossing order; drift finishers by score; I am out when I gave up', () => {
    const drivers = [drv('me', 0), drv('a', 1, { crossedMs: 80000 }), drv('b', 2, { crossedMs: 75000 }), drv('c', 3, { status: 'finished', timeMs: 90000, driftScore: 9000 }), drv('d', 4, { status: 'finished', timeMs: 70000, driftScore: 2000 })];
    const rows = liveOrder(drivers, { ...me, out: true }, [], true);
    assert.deepEqual(rows.map((r) => r.id), ['c', 'd', 'b', 'a', 'me']);
    assert.equal(rows[4]!.state, 'out');
  });

  it('works before the room view arrived (I am the only driver known)', () => {
    assert.deepEqual(livePosition(liveOrder([], me, [], false), 'me'), { position: 1, total: 1 });
  });

  it('ghost cars report how old their last message is', () => {
    const t = new GhostTrack();
    t.add({ t: 10, x: 0, y: 0, z: 0, heading: 0, vx: 10, vz: 0, d: 100, lap: 1 }, 'aurora_gt', 0, 'driving');
    t.add({ t: 10.2, x: 2, y: 0, z: 0, heading: 0, vx: 10, vz: 0, d: 102, lap: 1 }, 'aurora_gt', 0, 'driving');
    const [g] = ghostCars(new Map([['a', t]]), 13.2);
    assert.ok(Math.abs(g!.age - 3) < 1e-9);
  });
});
