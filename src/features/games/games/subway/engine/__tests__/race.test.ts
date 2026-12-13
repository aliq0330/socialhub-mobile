import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAX_ATTEMPTS,
  RESPAWN_DELAY,
  RaceSession,
  checkpointTick,
  decodeAttempt,
  decodeControl,
  encodeAttempt,
  encodeControl,
  pilotAttempt,
  verifyTape,
  type RaceTape,
} from '../race.ts';
import { Run, dt, type Control } from '../sim.ts';
import { pilot } from '../tape.ts';

/** Rides `inputs(t)` until the run crashes or finishes; returns the recorded buttons and the run. */
function ride(from: Control[], inputs: (t: number) => Control): { own: Control[]; run: Run } {
  const run = new Run();
  for (const u of from) run.step(u);
  const own: Control[] = [];
  while (!run.reason && run.finish === undefined && run.tick < 6000) {
    const u = inputs(run.time);
    own.push(u);
    run.step(u);
  }
  return { own, run };
}

/** The winning line with the shortcut jump two steps early: a tape of its own that still finishes (in 38.908 s). */
const ownLine = (t: number): Control => pilot(t, { jumps: [30.604 - 2 / 120] });
/** A line that leaves the road on the first bend. */
const crashLine = (t: number): Control => ({ ...pilot(t), steer: t > 3 ? 1 : pilot(t).steer });

describe('subway race tape', () => {
  it('encodes every digital button state as 0..35 and back', () => {
    const seen = new Set<number>();
    for (const steer of [-1, 0, 1])
      for (const throttle of [-1, 0, 1])
        for (const jump of [false, true])
          for (const flip of [false, true]) {
            const code = encodeControl({ steer, throttle, jump, flip });
            seen.add(code);
            assert.deepEqual(decodeControl(code), { steer, throttle, jump, flip });
          }
    assert.equal(seen.size, 36);
    assert.equal(Math.max(...seen), 35);
    assert.equal(encodeControl({ steer: 0.4 }), encodeControl({ steer: 1 }));
  });

  it('run-length encodes an attempt and rejects broken encodings', () => {
    const inputs: Control[] = [{}, {}, { steer: 1 }, { steer: 1 }, { steer: 1 }, { jump: true }];
    const runs = encodeAttempt(inputs);
    assert.deepEqual(runs, [4, 2, 5, 3, 13, 1]);
    assert.equal(decodeAttempt(runs)!.length, 6);
    for (const bad of [[], [4], [36, 1], [4, 0], [4, 1.5], [-1, 2], 'x', null, [4, 7000]]) assert.equal(decodeAttempt(bad), null, JSON.stringify(bad));
  });

  it('the recorded winning line is refused as a run of the player', () => {
    assert.deepEqual(verifyTape([pilotAttempt()]), { ok: false, error: 'pilot' });
  });

  it('a clean own line is verified with its exact finish time', () => {
    const { own, run } = ride([], ownLine);
    assert.ok(run.finish !== undefined && !run.reason);
    const verdict = verifyTape([encodeAttempt(own)], { solo: true });
    assert.equal(verdict.ok, true, verdict.error);
    assert.equal(verdict.timeMs, Math.round(run.finish! * 1000));
    assert.equal(verdict.attempts, 1);
    assert.equal(verdict.won, run.won);
  });

  it('a crash, a respawn at the checkpoint and a finish give riding time plus the respawn delay', () => {
    const first = ride([], crashLine);
    assert.ok(first.run.reason, 'the crash line must crash');
    const back = checkpointTick(first.run);
    assert.ok(back > 0 && back < first.run.tick);
    const prefix = first.own.slice(0, back);
    const second = ride(prefix, ownLine);
    assert.ok(second.run.finish !== undefined);
    const tape: RaceTape = [encodeAttempt(first.own), encodeAttempt(second.own)];
    const verdict = verifyTape(tape);
    assert.equal(verdict.ok, true, verdict.error);
    const expected = first.run.dead! + RESPAWN_DELAY + second.run.finish! - back * dt;
    assert.equal(verdict.timeMs, Math.round(expected * 1000));
    assert.equal(verdict.attempts, 2);
    assert.deepEqual(verifyTape(tape, { solo: true }), { ok: false, error: 'too_long' });
  });

  it('refuses tapes the simulation does not reproduce', () => {
    const { own } = ride([], ownLine);
    const good = encodeAttempt(own);
    // One step cut: the line no longer reaches the finish on its last step.
    const short = good.slice();
    short[short.length - 1]!--;
    if (short[short.length - 1] === 0) short.splice(-2, 2);
    assert.equal(verifyTape([short]).ok, false);
    // Extra steps after the finish.
    assert.equal(verifyTape([[...good, 4, 10]]).error, 'mismatch');
    // A "crash" attempt that never crashed.
    assert.equal(verifyTape([good, good]).error, 'mismatch');
    // Junk.
    assert.equal(verifyTape('nope').error, 'format');
    assert.equal(verifyTape([]).error, 'format');
    assert.equal(verifyTape(Array.from({ length: MAX_ATTEMPTS + 1 }, () => good)).error, 'too_long');
  });

  it('the phone session writes the tape the verifier accepts, with the same clock', () => {
    const s = new RaceSession();
    let crashed = false;
    let guard = 0;
    while (s.phase !== 'finished' && guard++ < 20000) {
      const t = s.run.time;
      const held = s.attempt === 1 ? crashLine(t) : ownLine(t);
      s.advance(dt, { steer: held.steer, throttle: held.throttle });
      if (held.jump) s.press('jump');
      if (held.flip) s.press('flip');
      if (s.phase === 'down') crashed = true;
    }
    assert.ok(crashed);
    assert.equal(s.phase, 'finished');
    const tape = s.tape()!;
    assert.equal(tape.length, 2);
    const verdict = verifyTape(tape);
    assert.equal(verdict.ok, true, verdict.error);
    assert.equal(verdict.timeMs, Math.round(s.officialTime() * 1000));
  });
});

describe('solo run tape for the leaderboard', () => {
  it('a full run that crossed the line gives the tape the verifier accepts with the same time; practice gives none', async () => {
    const { Session } = await import('../session.ts');
    const s = new Session();
    s.reset('start');
    let guard = 0;
    while (s.mode === 'play' && guard++ < 6000) {
      const u = ownLine(s.run.time);
      if (u.jump) s.press('jump');
      if (u.flip) s.press('flip');
      s.advance(dt, { steer: u.steer, throttle: u.throttle });
    }
    const tape = s.fullRunTape();
    assert.ok(tape, 'a finished full run has a tape');
    const verdict = verifyTape(tape, { solo: true });
    assert.equal(verdict.ok, true, verdict.error);
    assert.equal(verdict.timeMs, Math.round(s.result().time * 1000));
    s.reset('back');
    assert.equal(s.fullRunTape(), null, 'practice from a checkpoint is never sent');
  });
});

describe('subway race: other math libraries', () => {
  it('verifies the same time when sin, cos, atan2, exp, acos and asin round differently (Hermes on the phone vs V8 on the server)', () => {
    const tape: RaceTape = [pilotAttempt()];
    const own = (t: number) => pilot(t, { jumps: [30.604 - 2 / 120] });
    const g = new Run();
    const inputs: Control[] = [];
    while (g.finish === undefined && !g.reason) {
      const u = own(g.time);
      inputs.push(u);
      g.step(u);
    }
    const ownTape: RaceTape = [encodeAttempt(inputs)];
    const before = verifyTape(ownTape, { solo: true });
    assert.equal(before.ok, true);
    assert.equal(verifyTape(tape, { solo: true }).error, 'pilot');

    const names = ['sin', 'cos', 'atan2', 'exp', 'acos', 'asin'] as const;
    const saved = names.map((n) => Math[n]);
    for (const sign of [1, -1]) {
      // One unit in the last place, up or down: what a different libm may return.
      names.forEach((n, i) => {
        const f = saved[i] as (...a: number[]) => number;
        (Math as unknown as Record<string, unknown>)[n] = (...a: number[]) => {
          const v = f(...a);
          return v * (1 + sign * Number.EPSILON);
        };
      });
      try {
        const after = verifyTape(ownTape, { solo: true });
        assert.equal(after.ok, true);
        assert.equal(after.timeMs, before.timeMs);
      } finally {
        names.forEach((n, i) => {
          (Math as unknown as Record<string, unknown>)[n] = saved[i];
        });
      }
    }
  });
});
