import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { autopilot } from '../autopilot.ts';
import { COUNTDOWN_SECONDS, SNAPSHOT_EVERY_TICKS } from '../config.ts';
import { encodeInput, type CarInput } from '../input.ts';
import { createRace, raceResults, stepRace, type RaceSettings } from '../race.ts';
import {
  createTapeRecorder, decodeInputs, decodeSnapshots, encodeInputs, encodeSnapshots, fromBase64, snapshotOf, stateOf, toBase64,
  type RaceTape,
} from '../tape.ts';
import { ghostSettings, maxTapeTicks, verifyRun, type RunEntry } from '../verify.ts';

const SETTINGS: RaceSettings = { trackId: 'city_night', laps: 1, mode: 'classic', nitro: true, collisions: true, finishWindowSeconds: 30 };
const ENTRY: RunEntry = { vehicleId: 'aurora_gt', paint: 2, slot: 3 };

/** What the phone does in a ghost race: its own car on its own slot, every step recorded. `tweak` can disturb the inputs. */
function drive(settings = SETTINGS, entry = ENTRY, tweak?: (tick: number, i: CarInput) => CarInput) {
  const race = createRace(ghostSettings(settings), [{ id: 'me', vehicleId: entry.vehicleId, paint: entry.paint, slot: entry.slot }], COUNTDOWN_SECONDS);
  const car = race.cars[0]!;
  const rec = createTapeRecorder();
  for (let t = 1; t < 60 * 400 && car.progress.finishTick === null; t++) {
    let i = race.phase === 'countdown' ? { steer: 0, throttle: 0, brake: 0, nitro: false, drift: false, respawn: false } : autopilot(car.state, race.track, { speedFactor: 0.95 });
    if (t % 300 > 240 && race.phase === 'racing') i = { ...i, nitro: true };
    if (tweak) i = tweak(t, i);
    stepRace(race, { me: rec.input(i) });
    rec.after(car.state);
  }
  return { race, car, tape: rec.tape(), result: raceResults(race)[0]! };
}

describe('racing tape encoding', () => {
  it('base64 round-trips every length and rejects junk', () => {
    for (let n = 0; n < 20; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      assert.deepEqual(fromBase64(toBase64(b)), b);
    }
    assert.equal(fromBase64('abc'), null);
    assert.equal(fromBase64('ab$='), null);
  });

  it('inputs round-trip through run-length coding and wrong totals are refused', () => {
    const codes = [0, 0, 0, encodeInput({ steer: -0.5, throttle: 1, brake: 0, nitro: true, drift: false, respawn: false }), 300, 300, 0x1fff];
    const text = encodeInputs(codes);
    assert.deepEqual(decodeInputs(text, codes.length, 100), codes);
    assert.equal(decodeInputs(text, codes.length + 1, 100), null);
    assert.equal(decodeInputs(text, codes.length, 3), null);
    assert.equal(decodeInputs('////', 1, 100), null);
  });

  it('snapshots are exact and refuse non-finite values', () => {
    const { car } = drive();
    const snap = snapshotOf(car.state);
    const back = decodeSnapshots(encodeSnapshots([snap, snap]), 2)!;
    assert.deepEqual(back[1], snap);
    assert.deepEqual(stateOf(back[0]!), car.state);
    assert.equal(decodeSnapshots(encodeSnapshots([snap]), 2), null);
    assert.equal(stateOf(snap.map((v, i) => (i === 0 ? Number.NaN : v))), null);
  });
});

describe('racing tape verification (ghost race)', () => {
  it('an honest run verifies with the same time, laps and drift score', () => {
    const { tape, result } = drive();
    const out = verifyRun(SETTINGS, ENTRY, tape);
    assert.ok(out.ok, JSON.stringify(out));
    assert.equal(out.result.timeMs, result.timeMs);
    assert.deepEqual(out.result.lapMs, result.lapMs);
    assert.equal(out.result.driftScore, result.driftScore);
    assert.ok(result.timeMs! > 30_000, 'a real lap');
    assert.ok(tape.snaps.length > 0 && tape.inputs.length < 40_000, `tape size ${tape.inputs.length + tape.snaps.length}`);
  });

  it('survives last-bit differences between engines (every snapshot nudged by 1e-9)', () => {
    const { tape } = drive();
    const snaps = decodeSnapshots(tape.snaps, Math.floor(tape.ticks / SNAPSHOT_EVERY_TICKS))!;
    const nudged = snaps.map((s) => s.map((v, i) => (i < 12 ? v + 1e-9 : v)));
    const out = verifyRun(SETTINGS, ENTRY, { ...tape, snaps: encodeSnapshots(nudged) });
    assert.ok(out.ok, JSON.stringify(out));
  });

  it('verifies a run driven with a different maths library (sin/cos/atan2/sqrt off by one bit)', () => {
    const M = Math as unknown as Record<string, (...a: number[]) => number>;
    const orig = { sin: Math.sin, cos: Math.cos, atan2: Math.atan2, sqrt: Math.sqrt, exp: Math.exp };
    const ulp = (v: number) => v * (1 + 2.220446049250313e-16);
    for (const k of Object.keys(orig) as (keyof typeof orig)[]) M[k] = (...a: number[]) => ulp((orig[k] as (...b: number[]) => number)(...a));
    let phone;
    try {
      phone = drive(SETTINGS, ENTRY, (_, i) => ({ ...i, drift: Math.abs(i.steer) > 0.5 }));
    } finally {
      Object.assign(Math, orig);
    }
    const out = verifyRun(SETTINGS, ENTRY, phone.tape);
    assert.ok(out.ok, JSON.stringify(out));
    assert.ok(Math.abs(out.result.timeMs! - phone.result.timeMs!) <= 17, `${out.result.timeMs} vs ${phone.result.timeMs}`);
  });

  it('refuses a teleport: a snapshot moved 1 m forward', () => {
    const { tape } = drive();
    const snaps = decodeSnapshots(tape.snaps, Math.floor(tape.ticks / SNAPSHOT_EVERY_TICKS))!;
    snaps[3]![0] = snaps[3]![0]! + 1;
    const out = verifyRun(SETTINGS, ENTRY, { ...tape, snaps: encodeSnapshots(snaps) });
    assert.equal(out.ok, false);
    assert.equal(!out.ok && out.reason, 'diverged');
  });

  it('refuses a full nitro tank that the replay did not earn', () => {
    const { tape } = drive();
    const snaps = decodeSnapshots(tape.snaps, Math.floor(tape.ticks / SNAPSHOT_EVERY_TICKS))!;
    snaps[2]![15] = 1;
    assert.equal(verifyRun(SETTINGS, ENTRY, { ...tape, snaps: encodeSnapshots(snaps) }).ok, false);
  });

  it('refuses inputs edited after the run (the snapshots no longer match)', () => {
    const honest = drive();
    const codes = decodeInputs(honest.tape.inputs, honest.tape.ticks, maxTapeTicks())!;
    for (let t = 400; t < 460; t++) codes[t] = encodeInput({ steer: 1, throttle: 1, brake: 0, nitro: true, drift: false, respawn: false });
    const out = verifyRun(SETTINGS, ENTRY, { ...honest.tape, inputs: encodeInputs(codes) });
    assert.equal(out.ok, false);
  });

  it('refuses a run that never crosses the line, a wrong slot, car or settings, and junk', () => {
    const { tape } = drive();
    const cut = decodeInputs(tape.inputs, tape.ticks, maxTapeTicks())!.slice(0, 1200);
    const short: RaceTape = { v: 1, inputs: encodeInputs(cut), ticks: cut.length, snaps: encodeSnapshots(decodeSnapshots(tape.snaps, Math.floor(tape.ticks / SNAPSHOT_EVERY_TICKS))!.slice(0, 5)) };
    assert.equal((verifyRun(SETTINGS, ENTRY, short) as { reason: string }).reason, 'not_finished');
    assert.equal(verifyRun(SETTINGS, { ...ENTRY, slot: 0 }, tape).ok, false, 'the grid slot is part of the run');
    assert.equal((verifyRun(SETTINGS, { ...ENTRY, vehicleId: 'rocket' }, tape) as { reason: string }).reason, 'bad_vehicle');
    assert.equal((verifyRun({ ...SETTINGS, laps: 4 }, ENTRY, tape) as { reason: string }).reason, 'bad_settings');
    assert.equal((verifyRun(SETTINGS, ENTRY, { ...tape, v: 2 }) as { reason: string }).reason, 'bad_tape');
    assert.equal((verifyRun(SETTINGS, ENTRY, { ...tape, ticks: maxTapeTicks() + 1 }) as { reason: string }).reason, 'too_long');
  });

  it('a run with a respawn and a drift-mode race verify too', () => {
    // Drive into the wall and ask to be put back, then carry on.
    const wall = drive(SETTINGS, ENTRY, (t, i) => (t > 400 && t < 520 ? { ...i, steer: 1 } : t >= 520 && t < 530 ? { ...i, respawn: true } : i));
    assert.ok(verifyRun(SETTINGS, ENTRY, wall.tape).ok);
    const driftSettings: RaceSettings = { ...SETTINGS, trackId: 'mountain_pass', mode: 'drift' };
    const d = drive(driftSettings, { vehicleId: 'nomad_x', paint: 0, slot: 0 }, (_, i) => ({ ...i, drift: Math.abs(i.steer) > 0.4 }));
    const out = verifyRun(driftSettings, { vehicleId: 'nomad_x', paint: 0, slot: 0 }, d.tape);
    assert.ok(out.ok, JSON.stringify(out));
    assert.equal(out.result.driftScore, d.result.driftScore);
  });
});
