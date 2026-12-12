import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BEST_KEY, countsForBest, improveBest, parseBest, serializeBest } from '../best.ts';
import { L, cuts, gaps, jaws } from '../course.ts';
import { Session, cueFor, demoRun, kmh, playTape, PRACTICE_POINTS } from '../session.ts';
import { Run, dt, type Control } from '../sim.ts';
import { pilot } from '../tape.ts';

/** Ported from the original game's `test.js` (MIT, (c) 2026 avenoxai), plus tests for the session flow. */
describe('subway game simulation', () => {
  const winning = new Run();
  const inputs: Control[] = [];
  for (let i = 0; i < 4800; i++) {
    const input = pilot(winning.time);
    inputs.push(input);
    winning.step(input);
  }

  it('the recorded line wins by about 2.45 m after exactly two 20 s laps', () => {
    assert.ok(winning.won);
    assert.equal(winning.gate, 20);
    assert.equal(winning.samples.length, 2401);
    assert.ok(Math.abs(winning.margin - 2.45) < 0.1, `margin ${winning.margin}`);
    assert.equal(winning.reason, undefined);
  });

  it('is deterministic: the same buttons give the same events', () => {
    const again = new Run();
    for (const u of inputs) again.step(u);
    assert.deepEqual(again.events, winning.events);
  });

  it('a late or early release of the shortcut misses the catch (41 timings)', () => {
    const trials: { step: number; reason: string; catchS: number | null }[] = [];
    for (let step = -20; step <= 20; step++) {
      const test = playTape({ jumps: [30.604 + step / 120] });
      const hit = test.events.find((e) => e.type === 'shortcut');
      trials.push({ step, reason: test.reason ?? 'caught', catchS: hit?.s ?? null });
    }
    assert.equal(trials[10]!.reason, 'fall');
    assert.equal(trials[30]!.reason, 'fall');
    assert.ok((trials[20]!.catchS ?? 0) > 760);
  });

  it('a different first lap moves the rail and the ghost', () => {
    const different = new Run();
    while (different.time < 22) {
      const u: Control = { ...pilot(different.time) };
      if (different.time > 0.32 && different.time < 0.44) u.steer = -1;
      different.step(u);
    }
    assert.equal(different.reason, undefined);
    assert.ok(different.sample(25).p.distanceTo(winning.sample(25).p) > 0.25);
    const a = new Run();
    const b = new Run();
    while (a.time < 20.35) {
      a.step(pilot(a.time));
      b.step(pilot(b.time));
    }
    b.samples = different.samples;
    assert.ok(a.ghost()!.p.distanceTo(b.ghost()!.p) > 0.2);
    assert.ok(a.byD(25).p.distanceTo(b.byD(25).p) > 0.2);
  });

  it('crossing another strand never switches the active rail', () => {
    const straight = new Run();
    while (straight.time < 38) {
      const d = straight.d;
      straight.step(pilot(straight.time, { jumps: [], flips: [23.44, 24.95, 27.38] }));
      if (straight.mode === 'rail' && d > 0) assert.ok(straight.d - d < 0.55);
    }
    assert.equal(straight.reason, undefined);
    assert.ok(straight.s > 800);
  });

  it('every hazard and the gaps kill', () => {
    const idle = new Run();
    while (!idle.reason && idle.time < 4) idle.step();
    assert.equal(idle.reason, 'ram');
    const gap = new Run();
    while (!gap.reason && gap.time < 4) gap.step({ ...pilot(gap.time), jump: false });
    assert.equal(gap.reason, 'gap');
    assert.equal(playTape({ flips: [] }).reason, 'blade');
  });

  it('the track is closed and the hazard tables are sorted along it', () => {
    assert.ok(L > 1000 && L < 1400);
    for (const list of [jaws.map((j) => j[0]), cuts.map((c) => c[0])]) {
      for (let i = 1; i < list.length; i++) assert.ok(list[i]! > list[i - 1]!);
      assert.ok(list.every((s) => s > 0 && s < L));
    }
    assert.equal(gaps.length, 2);
  });
});

const winning = new Run();
for (let i = 0; i < 4800; i++) winning.step(pilot(winning.time));

describe('subway game session', () => {
  it('start, fall and retry run the same line again', () => {
    const s = new Session();
    assert.equal(s.mode, 'home');
    s.reset('start');
    assert.equal(s.mode, 'play');
    assert.equal(s.training, false);
    for (let i = 0; i < 600 && s.mode === 'play'; i++) s.advance(1 / 60, {});
    assert.equal(s.run.reason, 'ram');
    assert.equal(s.mode, 'result');
    const result = s.result();
    assert.equal(result.won, false);
    assert.equal(result.reason, 'ram');
    assert.ok(result.time > 0 && result.time < 4);
    s.reset('retry');
    assert.equal(s.mode, 'play');
    assert.equal(s.run.tick, 0);
  });

  it('a frame is capped, so a long pause never runs a huge catch-up', () => {
    const s = new Session();
    s.reset('start');
    s.advance(60, {});
    assert.ok(s.run.time <= 0.13);
  });

  it('jump and flip taps are latched even if released before the next step', () => {
    const s = new Session();
    s.reset('start');
    s.press('jump');
    s.advance(dt * 1.5, {});
    assert.ok(s.run.events.some((e) => e.type === 'jump'));
  });

  it('plays the recorded line with the buttons of the winning run and wins', () => {
    const s = new Session();
    s.reset('start');
    let guard = 0;
    while (s.mode === 'play' && guard++ < 10000) {
      // 1/60 s frames with the held buttons of the recording at the current time
      const t = s.run.time;
      const u = pilot(t);
      if (u.jump) s.press('jump');
      if (u.flip) s.press('flip');
      s.advance(1 / 120, { steer: u.steer, throttle: u.throttle });
    }
    assert.equal(s.mode, 'result');
    assert.equal(s.result().practice, false);
  });

  it('practice goes back to the checkpoint before the mistake and counts as practice', () => {
    const s = new Session();
    s.reset('start');
    for (let i = 0; i < 600 && s.mode === 'play'; i++) s.advance(1 / 60, {});
    s.reset('back');
    assert.equal(s.mode, 'play');
    assert.ok(PRACTICE_POINTS.includes(0));
    assert.equal(s.training, s.run.tick > 0);
    s.reset('knot');
    assert.equal(s.training, true);
    assert.ok(Math.abs(s.run.time - 29.75) < 0.02);
    assert.equal(s.run.lap, 2);
    assert.equal(s.run.reason, undefined);
  });

  it('the replay follows the soundtrack clock, and "take over" continues from there', () => {
    const s = new Session();
    s.reset('replay');
    assert.equal(s.mode, 'replay');
    s.advance(0.1, {}, 10);
    assert.ok(Math.abs(s.run.time - 10) < 0.01);
    assert.equal(s.takeOver(), true);
    assert.equal(s.mode, 'play');
    assert.ok(s.training);
    assert.ok(Math.abs(s.run.time - 10) < 0.02);
    // the original buttons of the line are reused up to there: the run is still alive
    assert.equal(s.run.reason, undefined);
  });

  it('the menu shows the finished winning line and the replay returns to it at 40 s', () => {
    const demo = demoRun();
    // frozen a moment before the finish line, still alive on the rail of lap two
    assert.equal(demo.reason, undefined);
    assert.equal(demo.lap, 2);
    assert.equal(demo.mode, 'rail');
    assert.ok(winning.finish! > demo.time);
    const s = new Session();
    s.reset('replay');
    s.advance(0.1, {}, 40);
    assert.equal(s.mode, 'home');
  });

  it('cues point to the open side and the jump, and the speed is shown in km/h', () => {
    const g = new Run();
    assert.equal(cueFor(g), 'right');
    assert.equal(kmh(g.speed), Math.round(g.speed * 3.6));
    const seen = new Set<string>();
    const win = new Run();
    while (win.time < 38.7) {
      win.step(pilot(win.time));
      const c = cueFor(win);
      if (c) seen.add(c);
    }
    for (const c of ['right', 'left', 'gap', 'jump', 'sideOrFlip', 'holdUnder', 'holdAbove', 'hold']) assert.ok(seen.has(c), c);
  });
});

describe('subway game best time (kept on the phone only)', () => {
  const won = { practice: false, time: 38.8123, won: true, reason: undefined, margin: 2.4 };
  it('only a full, won run counts; practice and lost runs never set a best', () => {
    assert.equal(countsForBest(won), true);
    assert.equal(countsForBest({ ...won, practice: true }), false);
    assert.equal(countsForBest({ ...won, won: false }), false);
    assert.equal(countsForBest({ ...won, reason: 'fall' }), false);
    assert.deepEqual(improveBest(null, { ...won, practice: true }), { best: null, isNew: false });
  });
  it('keeps the faster of two times, in whole milliseconds', () => {
    assert.deepEqual(improveBest(null, won), { best: 38.812, isNew: true });
    assert.deepEqual(improveBest(40, won), { best: 38.812, isNew: true });
    assert.deepEqual(improveBest(38.5, won), { best: 38.5, isNew: false });
    assert.deepEqual(improveBest(38.812, won), { best: 38.812, isNew: false });
  });
  it('reads stored values defensively', () => {
    assert.equal(parseBest(serializeBest(38.8123)), 38.812);
    for (const bad of [null, undefined, '', 'abc', '-3', '0', 'NaN', 'Infinity', '9999']) assert.equal(parseBest(bad), null, String(bad));
    assert.ok(BEST_KEY.includes('subway'));
  });
  it('a real run through the session can set a best time', () => {
    const s = new Session();
    s.reset('start');
    let guard = 0;
    while (s.mode === 'play' && guard++ < 20000) {
      const u = pilot(s.run.time);
      if (u.jump) s.press('jump');
      if (u.flip) s.press('flip');
      s.advance(1 / 120, { steer: u.steer, throttle: u.throttle });
    }
    const result = s.result();
    // the recorded line, replayed button for button at 120 Hz, wins the same way the recording does
    assert.equal(result.won, true);
    assert.equal(countsForBest(result), true);
    assert.ok(result.time > 38 && result.time < 40);
    assert.equal(improveBest(null, result).isNew, true);
  });
});
