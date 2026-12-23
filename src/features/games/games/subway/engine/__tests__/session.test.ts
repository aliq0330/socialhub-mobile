import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { autopilot } from '../autopilot.ts';
import { ALL_STARS, bestKey, improveBest, NO_BEST, parseBest, starCount } from '../best.ts';
import { decodeTape, MAX_TICKS, RaceSession, readSetup, Recorder, verifyTape } from '../race.ts';
import { MAX_SEED, type RunSetup } from '../rules.ts';
import { freshSeed, INTRO, Session, starsOf, type RunResult } from '../session.ts';

const SETUP: RunSetup = { course: 'reef', level: 'easy', seed: 42 };

/** Rides a run alone to its result; `play` false = nobody holds the buttons. */
function ride(setup: RunSetup, play = true): Session {
  const s = new Session(setup);
  s.start(setup);
  const pilot = autopilot();
  for (let i = 0; i < 60 * 240 && s.mode !== 'result'; i += 1) {
    const u = play ? pilot(s.run) : {};
    if (u.jump) s.press('jump');
    if (u.flip) s.press('flip');
    s.advance(1 / 60, { steer: u.steer });
  }
  return s;
}

describe('a run alone', () => {
  it('flies in, counts 3-2-1, rides, and ends with a result', () => {
    const s = new Session(SETUP);
    assert.equal(s.mode, 'home');
    s.start(SETUP);
    const seen: (number | null)[] = [];
    while (s.mode === 'intro') { const c = s.countdown(); if (seen.at(-1) !== c) seen.push(c); s.advance(0.05, {}); }
    assert.deepEqual(seen, [null, 3, 2, 1]);
    assert.ok(s.intro >= INTRO);
    assert.equal(s.countdown(), 0, 'off!');
    const r = ride(SETUP).result();
    assert.ok(r.finished && r.way === 1 && r.time > 20);
    assert.ok(r.margin !== null && Number.isFinite(r.margin));
    assert.equal(r.won, r.margin! > 0);
  });

  it('ends early when the lives are gone, and says why', () => {
    const r = ride({ ...SETUP, level: 'hard', course: 'volcano' }, false).result();
    assert.ok(!r.finished && !r.won && r.stars === 0);
    assert.ok(r.reason && r.way < 1);
  });

  it('gives a star for the finish, the rival and a clean ride', () => {
    assert.equal(starsOf({ finished: false, won: false, falls: 0 }), 0);
    assert.equal(starsOf({ finished: true, won: false, falls: 2 }), 1);
    assert.equal(starsOf({ finished: true, won: true, falls: 2 }), 2);
    assert.equal(starsOf({ finished: true, won: true, falls: 0 }), 3);
  });

  it('draws a fresh seed the server accepts', () => {
    for (const x of [0, 0.5, 0.999999999]) assert.ok(readSetup({ ...SETUP, seed: freshSeed(() => x) }), String(x));
  });
});

describe('the tape of a run', () => {
  it('gives the server the same time as the phone', () => {
    const s = ride(SETUP);
    const v = verifyTape(s.tape(), SETUP, { solo: true });
    assert.ok(v.ok);
    assert.equal(v.timeMs, Math.round(s.run.finish! * 1000));
    assert.equal(v.won, s.result().won);
    assert.equal(v.attempts, s.run.falls + 1);
  });

  it('belongs to its own course, level and seed', () => {
    const tape = ride(SETUP).tape();
    assert.equal(verifyTape(tape, { ...SETUP, seed: 43 }).ok, false);
    assert.equal(verifyTape(tape, { ...SETUP, course: 'glacier' }).ok, false);
    assert.equal(verifyTape(tape, { ...SETUP, course: 'moon' }).error, 'format');
    assert.equal(verifyTape(tape, null).error, 'format');
  });

  it('refuses what is not a tape, a cut one and one that goes on after the finish', () => {
    const tape = ride(SETUP).tape()!;
    assert.equal(verifyTape([...tape, 1, 30], SETUP).error, 'mismatch');
    assert.equal(verifyTape(tape.slice(0, -40), SETUP).error, 'not_finished');
    for (const bad of [null, [], [1], [24, 5], [-1, 5], [1.5, 5], [1, 0], [1, MAX_TICKS + 1], 'x', [[1, 5]]]) assert.equal(decodeTape(bad), null, JSON.stringify(bad));
  });

  it('is short: equal steps are counted, not repeated', () => {
    const r = new Recorder();
    for (let i = 0; i < 500; i += 1) r.add({ steer: 1 });
    r.add({ steer: 1, jump: true });
    assert.equal(r.tape.length, 4);
    assert.equal(decodeTape(r.tape)!.length, 501);
  });

  it('reads only setups that exist', () => {
    assert.deepEqual(readSetup({ ...SETUP, extra: 1 }), SETUP);
    for (const bad of [{ ...SETUP, seed: 0 }, { ...SETUP, seed: 1.5 }, { ...SETUP, seed: MAX_SEED + 1 }, { ...SETUP, level: 'expert' }, {}, 'x']) assert.equal(readSetup(bad), null);
  });
});

describe('a race', () => {
  it('goes on after falls, and its official time is the one of the tape', () => {
    const s = new RaceSession(SETUP);
    const pilot = autopilot();
    let clumsy = 0;
    while (s.phase === 'riding' || s.phase === 'down') {
      const u = pilot(s.run);
      // Rides into the first obstacle on purpose.
      if (s.run.falls === 0) clumsy += 1;
      else { if (u.jump) s.ride.press('jump'); if (u.flip) s.ride.press('flip'); }
      s.advance(1 / 60, s.run.falls === 0 ? { steer: -1 } : { steer: u.steer });
    }
    assert.ok(clumsy > 0 && s.run.falls >= 1);
    assert.equal(s.phase, 'finished');
    assert.equal(verifyTape(s.ride.tape(), SETUP).timeMs, Math.round(s.officialTime() * 1000));
  });
});

describe('best times and stars', () => {
  const result = (over: Partial<RunResult>): RunResult => ({ setup: SETUP, finished: true, time: 60, won: true, margin: 1, falls: 0, sparks: 0, allSparks: 9, way: 1, reason: undefined, stars: 3, ...over });
  it('get better each on their own, per course and level', () => {
    let { table, isNew } = improveBest(NO_BEST, result({ time: 60, stars: 1 }));
    assert.ok(isNew);
    ({ table, isNew } = improveBest(table, result({ time: 64, stars: 3 })));
    assert.ok(!isNew, 'slower');
    assert.deepEqual(table[bestKey('reef', 'easy')], { time: 60, stars: 3 });
    ({ table } = improveBest(table, result({ setup: { ...SETUP, course: 'volcano', level: 'hard' }, time: 90, stars: 2 })));
    assert.equal(starCount(table), 5);
    assert.equal(improveBest(table, result({ finished: false })).table, table);
    assert.equal(ALL_STARS, 45);
  });
  it('survive damaged storage', () => {
    assert.deepEqual(parseBest('nope'), NO_BEST);
    assert.deepEqual(parseBest('{"reef:easy":{"time":61.2,"stars":9},"moon:easy":{"time":5,"stars":1},"reef:hard":{"time":-1}}'), { 'reef:easy': { time: 61.2, stars: 1 } });
  });
});
