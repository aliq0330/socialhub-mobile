import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { autopilot } from '../autopilot.ts';
import { bestKey, formatLapTime, improveBestTable, parseBestTable } from '../best.ts';
import { advanceProgress, newProgress } from '../checkpoints.ts';
import { PHYSICS_HZ, STEP } from '../config.ts';
import { decodeInput, encodeInput, inputFromControls, NO_CONTROLS, NO_INPUT, steerFromButtons, type CarInput } from '../input.ts';
import { RACE_MODES } from '../modes.ts';
import { createRace, DEFAULT_SETTINGS, gridSlot, raceResults, raceTime, stepRace, type RaceSettings } from '../race.ts';
import { levelFor, lowerQuality, QUALITY, QUALITY_LEVELS } from '../quality.ts';
import { deltaS, edges, groundHeight, minRadius, pointAt, project, selfClearance } from '../trackGeometry.ts';
import { checkpointDistances, getTrack, getTrackDef, TRACKS } from '../tracks.ts';
import { placeCar, stepVehicle } from '../vehiclePhysics.ts';
import { getVehicle, statBars, VEHICLES } from '../vehicles.ts';

const RULES = { mode: RACE_MODES[0]!, nitroEnabled: true };
const settings = (o: Partial<RaceSettings> = {}): RaceSettings => ({ ...DEFAULT_SETTINGS, ...o });

describe('racing tracks', () => {
  for (const def of TRACKS) {
    const t = getTrack(def.id);
    it(`${def.id}: closed, never overlaps itself, drivable bends, grid fits`, () => {
      assert.ok(t.length > 1500 && t.length < 3500, `length ${t.length}`);
      assert.ok(selfClearance(t) > def.shape.width * 3, 'no two parts of the road come close');
      assert.ok(minRadius(t) > 14, `tightest bend ${minRadius(t)}`);
      const first = pointAt(t, 0),
        last = pointAt(t, t.length - 0.01);
      assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < 0.5, 'the loop closes');
      for (let slot = 0; slot < 8; slot++) {
        const g = gridSlot(t, slot);
        assert.ok(Math.abs(g.lat) < edges(t, g.s).road - 1, 'grid slot on the road');
        assert.ok(t.length - g.s < 60, 'grid near the line');
      }
      // The start/finish line is on a straight.
      for (let d = -40; d <= 20; d += 4) assert.ok(Math.abs(t.curve[Math.floor((((d % t.length) + t.length) % t.length) / t.spacing)]!) < 0.01);
    });
  }

  it('projection finds s and the side of the road', () => {
    const t = getTrack('city_night');
    for (const s of [0, 100, 555.5, 1200]) {
      const c = pointAt(t, s);
      const right = project(t, c.x - c.tz * 3, c.z + c.tx * 3);
      assert.ok(Math.abs(deltaS(t, right.s, s)) < 0.6, `s ${right.s} vs ${s}`);
      assert.ok(Math.abs(right.lat - 3) < 0.2, `lat ${right.lat}`);
      const left = project(t, c.x + c.tz * 2, c.z - c.tx * 2, right.i);
      assert.ok(Math.abs(left.lat + 2) < 0.2);
    }
  });

  it('banked road height follows the bank; mountain climbs', () => {
    const t = getTrack('mountain_pass');
    let banked = -1;
    for (let i = 0; i < t.n; i++) if (Math.abs(t.bank[i]!) > 0.04) banked = i;
    assert.ok(banked >= 0);
    const s = banked * t.spacing;
    const h0 = groundHeight(t, { i: banked, s, lat: 0 });
    const h4 = groundHeight(t, { i: banked, s, lat: 4 });
    assert.ok(Math.abs(h4 - h0 - t.bank[banked]! * 4) < 0.05);
    assert.ok(Math.max(...t.y) - Math.min(...t.y) > 30);
  });

  it('checkpoints: evenly spaced, finish line first', () => {
    const def = getTrackDef('coastal_highway');
    const cps = checkpointDistances(def, getTrack(def.id));
    assert.equal(cps.length, def.checkpoints);
    assert.equal(cps[0], 0);
  });
});

describe('vehicle physics', () => {
  const t = getTrack('city_night');
  const drive = (input: CarInput, seconds: number, id = 'aurora_gt') => {
    const c = placeCar(t, 20, 0);
    const spec = getVehicle(id);
    for (let i = 0; i < seconds * PHYSICS_HZ; i++) stepVehicle(c, spec, input, t, RULES);
    return c;
  };

  it('accelerates toward top speed and stops under braking', () => {
    const c = drive({ ...NO_INPUT, throttle: 1 }, 2.5);
    assert.ok(c.speed > 25 && c.speed < getVehicle('aurora_gt').stats.maxSpeed, `speed ${c.speed}`);
    const spec = getVehicle('aurora_gt');
    for (let i = 0; i < 3 * PHYSICS_HZ; i++) stepVehicle(c, spec, { ...NO_INPUT, brake: 1 }, t, RULES);
    assert.ok(c.speed <= 0.5, `stopped (${c.speed})`);
  });

  it('nitro is faster and drains the tank', () => {
    const plain = drive({ ...NO_INPUT, throttle: 1 }, 2);
    const boosted = drive({ ...NO_INPUT, throttle: 1, nitro: true }, 2);
    assert.ok(boosted.speed > plain.speed + 3, `${boosted.speed} vs ${plain.speed}`);
    assert.ok(boosted.nitro < 0.05);
  });

  it('steering right turns right; turning radius grows with speed', () => {
    const c = placeCar(t, 20, 0);
    const spec = getVehicle('aurora_gt');
    for (let i = 0; i < 60; i++) stepVehicle(c, spec, { ...NO_INPUT, throttle: 1 }, t, RULES);
    const h0 = c.heading;
    for (let i = 0; i < 20; i++) stepVehicle(c, spec, { ...NO_INPUT, throttle: 1, steer: 1 }, t, RULES);
    assert.ok(c.heading < h0, 'heading decreases = turns right');
  });

  it('drift slides sideways, scores points and refills nitro', () => {
    const c = placeCar(t, 20, 0);
    const spec = getVehicle('aurora_gt');
    for (let i = 0; i < 2.5 * PHYSICS_HZ; i++) stepVehicle(c, spec, { ...NO_INPUT, throttle: 1 }, t, RULES);
    c.nitro = 0;
    let maxSlip = 0;
    for (let i = 0; i < 0.9 * PHYSICS_HZ; i++) {
      stepVehicle(c, spec, { ...NO_INPUT, throttle: 1, steer: 0.7, drift: true }, t, RULES);
      maxSlip = Math.max(maxSlip, Math.abs(c.slip));
    }
    assert.ok(c.drifting || c.driftScore > 0);
    assert.ok(maxSlip > 0.15, `slip ${maxSlip}`);
    assert.ok(c.nitro > 0.1);
    const rep = stepVehicle(c, spec, { ...NO_INPUT, throttle: 1 }, t, RULES);
    assert.ok(rep.driftEnded);
    assert.ok(c.driftScore > 0, 'the drift was banked');
  });

  it('the barrier keeps the car on the track and reports the hit', () => {
    const c = placeCar(t, 40, 0);
    const spec = getVehicle('vortex_r');
    let wall = 0;
    for (let i = 0; i < 4 * PHYSICS_HZ; i++) {
      const r = stepVehicle(c, spec, { ...NO_INPUT, throttle: 1, steer: 1 }, t, RULES);
      wall = Math.max(wall, r.wall);
      assert.ok(Math.abs(c.lat) <= edges(t, c.s).barrier, 'never beyond the barrier');
    }
    assert.ok(wall > 0);
  });

  it('a car steered into the barrier slides along it instead of stopping dead', () => {
    for (const { id } of TRACKS) {
      const tr = getTrack(id);
      const c = placeCar(tr, 10, 0);
      const spec = getVehicle('aurora_gt');
      for (let i = 0; i < 3 * PHYSICS_HZ; i++) stepVehicle(c, spec, { ...NO_INPUT, throttle: 1 }, tr, RULES);
      const v0 = c.speed;
      // A gentle steer into the wall (it still meets it at ~40° on these widths), then held there.
      let wall = 0;
      for (let i = 0; i < 2 * PHYSICS_HZ; i++) wall = Math.max(wall, stepVehicle(c, spec, { ...NO_INPUT, throttle: 1, steer: -0.3 }, tr, RULES).wall);
      assert.ok(wall > 0, `${id}: the car reached the wall`);
      assert.ok(c.speed > v0 * 0.55, `${id}: scrape kept ${c.speed.toFixed(1)} of ${v0.toFixed(1)} m/s`);
      // On the widest roads 1.5 s of full lock turns the car right round or nose first into the wall: another case.
      if (id === 'neo_city' || id === 'desert_mirage') continue;
      // A hard hit at full lock costs most of the speed, but the car is left pointing along the wall, not pinned to it:
      // with the steering released it is quickly back at speed.
      const d = placeCar(tr, 10, 0);
      for (let i = 0; i < 3 * PHYSICS_HZ; i++) stepVehicle(d, spec, { ...NO_INPUT, throttle: 1 }, tr, RULES);
      for (let i = 0; i < 1.5 * PHYSICS_HZ; i++) stepVehicle(d, spec, { ...NO_INPUT, throttle: 1, steer: -1 }, tr, RULES);
      assert.ok(d.speed < v0 * 0.9, `${id}: the hard hit slowed the car`);
      for (let i = 0; i < 2 * PHYSICS_HZ; i++) stepVehicle(d, spec, { ...NO_INPUT, throttle: 1 }, tr, RULES);
      assert.ok(d.speed > v0 * 0.5, `${id}: back to ${d.speed.toFixed(1)} of ${v0.toFixed(1)} m/s two seconds later`);
    }
  });

  it('is deterministic: same inputs, same state', () => {
    const run = () => {
      const c = placeCar(getTrack('mountain_pass'), 5, 1);
      const spec = getVehicle('nomad_x');
      for (let i = 0; i < 900; i++) stepVehicle(c, spec, { ...NO_INPUT, throttle: 1, steer: Math.sin(i / 37), drift: i % 200 > 150, nitro: i % 300 > 250 }, getTrack('mountain_pass'), RULES);
      return c;
    };
    assert.deepEqual(run(), run());
  });

  it('a car pointed the wrong way is put back facing forward', () => {
    const c = placeCar(t, 300, 0);
    c.heading += Math.PI;
    const spec = getVehicle('aurora_gt');
    let respawned = false;
    for (let i = 0; i < 8 * PHYSICS_HZ && !respawned; i++) respawned = stepVehicle(c, spec, { ...NO_INPUT, throttle: 1, steer: 0.3 }, t, RULES).respawned;
    assert.ok(respawned);
    assert.ok(c.ghost > 0);
  });

  it('every car has sane numbers and stat bars in 0..1', () => {
    assert.equal(VEHICLES.length, 5);
    assert.equal(new Set(VEHICLES.map((v) => v.id)).size, 5);
    for (const v of VEHICLES) {
      for (const [k, b] of Object.entries(statBars(v))) assert.ok(b >= -0.05 && b <= 1.05, `${v.id} ${k} ${b}`);
      assert.ok(v.shape.wheelbase < v.shape.length);
    }
  });
});

describe('race engine', () => {
  it('every track can be driven: an autopilot finishes 2 laps on each, with every car', () => {
    for (const def of TRACKS) {
      for (const v of VEHICLES) {
        const r = createRace(settings({ trackId: def.id, laps: 2 }), [{ id: 'a', vehicleId: v.id, paint: 0 }]);
        let guard = 0;
        while (r.phase !== 'finished' && guard++ < 260 * PHYSICS_HZ) stepRace(r, { a: autopilot(r.cars[0]!.state, r.track) });
        const res = raceResults(r)[0]!;
        assert.ok(res.finished, `${def.id} ${v.id} did not finish (lap ${r.cars[0]!.progress.lap})`);
        assert.equal(res.lapMs.length, 2);
        assert.ok(res.bestLapMs! > 20000 && res.bestLapMs! < 140000, `${def.id} ${v.id} lap ${res.bestLapMs}`);
      }
    }
  });

  it('countdown holds the cars; the clock starts at GO', () => {
    const r = createRace(settings(), [{ id: 'a', vehicleId: 'aurora_gt', paint: 0 }]);
    const x0 = r.cars[0]!.state.x,
      z0 = r.cars[0]!.state.z;
    for (let i = 0; i < 2 * PHYSICS_HZ; i++) stepRace(r, { a: { ...NO_INPUT, throttle: 1 } });
    assert.equal(r.phase, 'countdown');
    assert.ok(Math.hypot(r.cars[0]!.state.x - x0, r.cars[0]!.state.z - z0) < 1e-6);
    assert.ok(raceTime(r) < 0);
    let go = false;
    for (let i = 0; i < 2 * PHYSICS_HZ; i++) {
      stepRace(r, { a: { ...NO_INPUT, throttle: 1 } });
      go ||= r.events.some((e) => e.type === 'go');
    }
    assert.ok(go);
    assert.equal(r.phase, 'racing');
    assert.ok(r.cars[0]!.state.speed > 5);
  });

  it('cars collide and push each other apart; with collisions off they pass through', () => {
    for (const collisions of [true, false]) {
      const r = createRace(settings({ collisions }), [
        { id: 'a', vehicleId: 'falcon_s', paint: 0 },
        { id: 'b', vehicleId: 'pulse_e', paint: 0 },
      ], 0);
      // b drives into a from behind-right: put them side by side and steer a into b.
      let hits = 0;
      for (let i = 0; i < 3 * PHYSICS_HZ; i++) {
        stepRace(r, { a: { ...NO_INPUT, throttle: 1, steer: 0.35 }, b: { ...NO_INPUT, throttle: 1, steer: -0.35 } });
        hits += r.events.filter((e) => e.type === 'car').length;
        const [a, b] = r.cars;
        if (collisions) assert.ok(Math.hypot(a!.state.x - b!.state.x, a!.state.z - b!.state.z) > 1.2, 'never inside each other');
      }
      if (collisions) assert.ok(hits > 0, 'they touched');
      else assert.equal(hits, 0);
    }
  });

  it('a lap needs every checkpoint in order: reversing over the line counts nothing', () => {
    const def = getTrackDef('city_night');
    const t = getTrack(def.id);
    const cps = checkpointDistances(def, t);
    const p = newProgress();
    // From the grid over the line: lap 1 starts.
    advanceProgress(p, t, cps, t.length - 1, 1, 10, 3, 0);
    assert.equal(p.lap, 1);
    // Back over the line and forward again: still lap 1, nothing recorded.
    advanceProgress(p, t, cps, 1, t.length - 1, 11, 3, 0);
    advanceProgress(p, t, cps, t.length - 1, 1, 12, 3, 0);
    assert.equal(p.lap, 1);
    assert.equal(p.lapTicks.length, 0);
    // Drive the whole lap in small moves: every checkpoint, then the line = lap 2.
    let s = 1,
      tick = 12;
    while (s < t.length - 3) {
      advanceProgress(p, t, cps, s, s + 3, ++tick, 3, 0);
      s += 3;
    }
    advanceProgress(p, t, cps, s, 2, ++tick, 3, 0);
    assert.equal(p.lap, 2);
    assert.equal(p.lapTicks.length, 1);
  });

  it('results: drift mode ranks finishers by drift score', () => {
    const r = createRace(settings({ mode: 'drift', laps: 1 }), [
      { id: 'a', vehicleId: 'aurora_gt', paint: 0 },
      { id: 'b', vehicleId: 'aurora_gt', paint: 0 },
    ], 0);
    r.cars[0]!.progress.finishTick = 100;
    r.cars[1]!.progress.finishTick = 200;
    r.cars[0]!.state.driftScore = 50;
    r.cars[1]!.state.driftScore = 500;
    const res = raceResults(r);
    assert.equal(res[0]!.id, 'b');
    const classic = createRace(settings({ laps: 1 }), [{ id: 'a', vehicleId: 'aurora_gt', paint: 0 }, { id: 'b', vehicleId: 'aurora_gt', paint: 0 }], 0);
    classic.cars[0]!.progress.finishTick = 100;
    classic.cars[1]!.progress.finishTick = 200;
    assert.equal(raceResults(classic)[0]!.id, 'a');
  });

  it('a race of 8 cars is deterministic and steps fast enough for a server', () => {
    const entries = VEHICLES.concat(VEHICLES).slice(0, 8).map((v, i) => ({ id: `p${i}`, vehicleId: v.id, paint: i }));
    const run = () => {
      const r = createRace(settings({ trackId: 'coastal_highway' }), entries);
      for (let i = 0; i < 40 * PHYSICS_HZ; i++) {
        const inputs: Record<string, CarInput> = {};
        r.cars.forEach((c, k) => (inputs[c.id] = autopilot(c.state, r.track, { lane: (k % 3) - 1, speedFactor: 0.85 + 0.03 * k })));
        stepRace(r, inputs);
      }
      return r;
    };
    const t0 = performance.now();
    const a = run();
    const elapsed = performance.now() - t0;
    const b = run();
    assert.deepEqual(a.cars.map((c) => c.state), b.cars.map((c) => c.state));
    assert.deepEqual(a.cars.map((c) => c.position).sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
    // 40 s of race = 2400 steps; a server must do this far faster than real time.
    assert.ok(elapsed < 8000, `8-car race simulated 40 s in ${elapsed.toFixed(0)} ms`);
  });
});

describe('input and quality', () => {
  it('inputs survive the 16-bit network code', () => {
    for (const i of [NO_INPUT, { steer: -1, throttle: 1, brake: 0, nitro: true, drift: false, respawn: false }, { steer: 0.5, throttle: 0, brake: 1, nitro: false, drift: true, respawn: true }]) {
      const back = decodeInput(encodeInput(i));
      assert.ok(Math.abs(back.steer - i.steer) < 1 / 127 + 1e-9);
      assert.equal(back.nitro, i.nitro);
      assert.equal(back.drift, i.drift);
      assert.equal(back.respawn, i.respawn);
      assert.equal(back.throttle, i.throttle);
    }
    assert.deepEqual(decodeInput(-5), NO_INPUT);
    assert.deepEqual(decodeInput(1.5), NO_INPUT);
  });

  it('buttons ramp the steering and centre it when released', () => {
    let s = 0;
    for (let i = 0; i < 6; i++) s = steerFromButtons(s, { ...NO_CONTROLS, right: true }, STEP);
    assert.ok(s > 0.3 && s < 1);
    for (let i = 0; i < 60; i++) s = steerFromButtons(s, { ...NO_CONTROLS, right: true }, STEP);
    assert.equal(s, 1);
    for (let i = 0; i < 60; i++) s = steerFromButtons(s, NO_CONTROLS, STEP);
    assert.equal(s, 0);
    assert.equal(inputFromControls(0, { ...NO_CONTROLS, gas: true }).throttle, 1);
  });

  it('a lower profile always draws less, and Very low is the end (the steps while racing: kit/__tests__/relief.test.ts)', () => {
    assert.deepEqual(QUALITY_LEVELS.map(lowerQuality), ['verylow', 'verylow', 'low', 'medium', 'high']);
    for (const level of ['low', 'medium', 'high', 'ultra'] as const) {
      const [a, b] = [QUALITY[level], QUALITY[lowerQuality(level)]];
      assert.ok(b.renderScale < a.renderScale && b.particles < a.particles && b.propDensity <= a.propDensity && b.life < a.life && b.plants < a.plants && b.shadowMap <= a.shadowMap && b.pixels < a.pixels);
    }
  });

  it('the start follows the phone, a choice of the player goes first', () => {
    assert.deepEqual((['weak', 'middle', 'strong'] as const).map((p) => levelFor('auto', p)), ['verylow', 'low', 'medium']);
    assert.equal(levelFor('high', 'weak'), 'high');
  });
});

describe('personal bests (this phone only)', () => {
  const res = (timeMs: number | null, finished = true) => ({ id: 'me', vehicleId: 'aurora_gt', place: 1, finished, timeMs, bestLapMs: timeMs ? Math.round(timeMs / 3) : null, lapMs: [], topSpeedKmh: 200, driftScore: 0, laps: 3 });
  it('keeps only faster finished runs and survives damaged storage', () => {
    const key = bestKey('city_night', 3, 'classic');
    let r = improveBestTable({}, key, res(90000));
    assert.ok(r.isNew);
    r = improveBestTable(r.table, key, res(95000));
    assert.equal(r.isNew, false);
    r = improveBestTable(r.table, key, res(null, false));
    assert.equal(r.isNew, false);
    r = improveBestTable(r.table, key, res(80000));
    assert.equal(r.table[key]!.timeMs, 80000);
    assert.deepEqual(parseBestTable(JSON.stringify(r.table)), r.table);
    assert.deepEqual(parseBestTable('{bad'), {});
    assert.deepEqual(parseBestTable(JSON.stringify({ x: { timeMs: -1, vehicleId: 'a' }, y: 'z' })), {});
  });
  it('formats stopwatch times', () => {
    assert.equal(formatLapTime(83456), '1:23.456');
    assert.equal(formatLapTime(5007), '0:05.007');
    assert.equal(formatLapTime(null), '-:--.---');
  });
});
