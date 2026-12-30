import assert from 'node:assert/strict';
import { test } from 'node:test';

import { autopilot } from '../autopilot.ts';
import { NO_CONTROLS, steerFromButtons, stopInput, tiltWheel } from '../input.ts';
import { createRace, stepRace, type RaceState } from '../race.ts';
import { isRival, rivalEntries, rivalInput, RIVALS, type Minds, type RivalLevel } from '../rivals.ts';
import { SETTINGS } from './support.ts';

const ME = { id: 'me', vehicleId: 'falcon_s', paint: 2 };
/** A race of the computer's drivers with somebody who drives at `mine` of the line-follower's speed. */
function drive(level: RivalLevel, mine: number, trackId = 'mountain_pass'): { race: RaceState; touches: number; home: number[] } {
  const race = createRace({ ...SETTINGS, trackId, laps: 1, finishWindowSeconds: 120 }, rivalEntries(ME, level, RIVALS.most));
  const minds: Minds = new Map();
  let touches = 0;
  while (race.phase !== 'finished' && race.tick < 60 * 240) {
    const inputs = Object.fromEntries(race.cars.map((c) => [c.id, isRival(c.id) ? rivalInput(race, c, level, minds) : autopilot(c.state, race.track, { speedFactor: mine })]));
    stepRace(race, inputs);
    touches += race.events.filter((e) => e.type === 'car').length;
  }
  return { race, touches, home: race.cars.map((c) => c.progress.finishTick ?? Infinity) };
}

test('the player starts behind the computer\'s drivers and nobody wears the same colour; without rivals one is alone', () => {
  assert.deepEqual(rivalEntries(ME, 'off', 5), [ME]);
  const grid = rivalEntries(ME, 'medium', RIVALS.most);
  assert.equal(grid.length, 6);
  assert.equal(grid[0]!.id, 'me');
  assert.equal(grid[0]!.slot, 5);
  assert.equal(new Set(grid.map((c) => c.slot)).size, 6);
  assert.ok(grid.slice(1).every((c) => c.paint !== ME.paint && isRival(c.id)));
  assert.ok(new Set(grid.map((c) => c.vehicleId)).size <= 3, 'at most two more kinds of cars to load');
});

test('every rival comes home, without rubbing along the others, and a harder level is faster', () => {
  const easy = drive('easy', 0.9);
  const hard = drive('hard', 0.9);
  for (const r of [easy, hard]) {
    assert.ok(r.home.every(Number.isFinite), 'everybody finishes');
    assert.ok(r.touches < 60, `contact ${r.touches}`);
  }
  assert.ok(Math.min(...hard.home.slice(1)) < Math.min(...easy.home.slice(1)));
  assert.equal(easy.race.cars[0]!.position, 1, 'a decent driver wins against easy');
  assert.ok(hard.race.cars[0]!.position > 1, 'and not against hard');
});

test('two races with the same drivers go the same way', () => {
  assert.deepEqual(drive('medium', 1).home, drive('medium', 1).home);
});

test('turning the phone is the wheel: on either side or upright, on both systems; lying flat says nothing', () => {
  const g = 9.8;
  const turn = 0.3;
  for (const sign of [1, -1]) {
    const upright = [Math.sin(turn) * g * sign, -Math.cos(turn) * g * sign] as const;
    const left = [-Math.cos(turn) * g * sign, -Math.sin(turn) * g * sign] as const;
    const right = [Math.cos(turn) * g * sign, Math.sin(turn) * g * sign] as const;
    const v = [upright, left, right].map(([x, y]) => tiltWheel(x, y)!);
    assert.ok(v.every((x) => x > 0.3 && Math.abs(x - v[0]!) < 1e-6), 'clockwise is right');
    assert.ok(tiltWheel(upright[0] * 0.5, upright[1] * 0.5)! > 0.3, 'leaned back counts the same');
  }
  assert.equal(tiltWheel(0, -g), 0);
  assert.equal(tiltWheel(0.4, 0.6), null);
  assert.equal(tiltWheel(-Math.cos(1.2) * g * 0 - g, -g * 0.99), 1);
});

test('a wheel is followed smoothly and wins over the buttons', () => {
  let s = 0;
  const held = { ...NO_CONTROLS, wheel: 0.5, left: true };
  s = steerFromButtons(s, held, 1 / 60);
  assert.ok(s > 0 && s < 0.5);
  for (let i = 0; i < 60; i++) s = steerFromButtons(s, held, 1 / 60);
  assert.ok(Math.abs(s - 0.5) < 0.01);
});

test('a car nobody drives stops and stays: it never rolls backwards', () => {
  const race = createRace({ ...SETTINGS, laps: 1 }, [ME]);
  const me = race.cars[0]!;
  let least = 0;
  for (let i = 0; i < 60 * 24; i += 1) {
    stepRace(race, { me: i < 60 * 12 ? autopilot(me.state, race.track, { speedFactor: 0.8 }) : stopInput(me.state.speed) });
    least = Math.min(least, me.state.speed);
  }
  assert.ok(Math.abs(me.state.speed) < 0.6, `still ${me.state.speed} m/s`);
  assert.ok(least > -1, `backwards at ${least} m/s`);
});
