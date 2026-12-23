import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { below, strengthOf, weaker } from '../device.ts';
import { createGovernor, easeFor, intervalOf, NO_EASE, SHARES, shareOf } from '../governor.ts';
import { surfaceFor } from '../surface.ts';

describe('how strong a phone is', () => {
  it('old and simple chips start low, those of the last years medium, the newest high', () => {
    for (const [gpu, os, want] of [
      ['Apple A11 GPU', 'ios', 'low'],
      ['Apple A13 GPU', 'ios', 'medium'],
      ['Apple A17 Pro GPU', 'ios', 'high'],
      ['Adreno (TM) 506', 'android', 'low'],
      ['Adreno (TM) 610', 'android', 'low'],
      ['Adreno (TM) 650', 'android', 'medium'],
      ['Adreno (TM) 740', 'android', 'high'],
      ['Mali-G52 MC2', 'android', 'low'],
      ['Mali-G57 MC2', 'android', 'low'],
      ['Mali-G78', 'android', 'medium'],
      ['Mali-G715-Immortalis MC11', 'android', 'high'],
      ['PowerVR Rogue GE8320', 'android', 'low'],
    ] as const) assert.equal(strengthOf(gpu, os), want, gpu);
  });
  it('an unknown Android chip is taken for a weak one, an iPhone that hides its name for an ordinary one', () => {
    assert.equal(strengthOf('', 'android'), 'low');
    assert.equal(strengthOf('Apple GPU', 'ios'), 'medium');
  });
  it('orders the levels', () => {
    assert.equal(weaker('high', 'medium'), 'medium');
    assert.equal(below('high'), 'medium');
    assert.equal(below('low'), 'low');
  });
});

/** Draws for `seconds` on a 60 Hz screen when one picture takes `cost(ease)` ms; the picture comes at the next refresh after it is done. */
function run(g: ReturnType<typeof createGovernor>, seconds: number, cost: () => number, waited: number, from = 0): { drawn: number; to: number } {
  let now = from;
  let drawn = 0;
  while (now < from + seconds * 1000) {
    now += 1000 / 60;
    if (!g.due(now)) continue;
    const at = now;
    drawn++;
    const ms = cost();
    g.frame(at, Math.max(0, ms - waited), waited, true);
    now += Math.max(0, Math.ceil(ms / (1000 / 60) - 1) * (1000 / 60));
  }
  return { drawn, to: now };
}

describe('the pace', () => {
  it('a phone that is quick enough is left alone', () => {
    const g = createGovernor({ measures: true });
    const { drawn } = run(g, 10, () => 8, 0);
    assert.deepEqual(g.ease, NO_EASE);
    assert.ok(drawn > 560, String(drawn));
  });
  it('a slow chip gives up pixels, and then half the pictures, until it is even', () => {
    const g = createGovernor({ measures: true });
    const { to } = run(g, 20, () => 44 * shareOf(g.ease) ** 2, 9);
    assert.ok(g.ease.picture > 0 && g.ease.half, JSON.stringify(g.ease));
    const { drawn } = run(g, 4, () => 44 * shareOf(g.ease) ** 2, 9, to);
    assert.ok(Math.abs(drawn - 120) < 8, String(drawn));
    assert.equal(g.spent, false);
  });
  it('slow sums are answered with less work first, not with fewer pixels', () => {
    const g = createGovernor({ measures: true });
    run(g, 3, () => 24, 0);
    assert.equal(g.ease.work, 1);
    assert.equal(g.ease.picture, 0);
  });
  it('says so when nothing helps any more', () => {
    const g = createGovernor({ measures: true });
    run(g, 40, () => 140, 60);
    assert.equal(g.spent, true);
  });
  it('a single stop or a view at rest says nothing', () => {
    const g = createGovernor({ measures: true });
    let now = 0;
    for (let i = 0; i < 400; i++) assert.equal(g.frame((now += i % 40 ? 16.7 : 400), 5, 0, true), null);
    for (let i = 0; i < 100; i++) assert.equal(g.frame((now += 90), 5, 0, false), null);
  });
  it('the first easing follows from what one picture takes', () => {
    assert.deepEqual(easeFor(8), NO_EASE);
    assert.equal(easeFor(16)!.half, false);
    assert.ok(easeFor(16)!.picture > 0);
    assert.equal(easeFor(30)!.half, true);
    assert.equal(easeFor(400), null);
  });
  it('pictures come a whole number of refreshes apart', () => {
    for (const hz of [60, 90, 120]) for (const half of [true, false]) {
      const n = intervalOf(1000 / hz, half, false) / (1000 / hz);
      assert.ok(Math.abs(n - Math.round(n)) < 1e-6, `${hz} ${half}`);
    }
  });
  it('shares fall and stay within sense', () => {
    for (let i = 1; i < SHARES.length; i++) assert.ok(SHARES[i]! < SHARES[i - 1]!);
    assert.ok(shareOf({ picture: 99, half: false, work: 0 }) >= 0.5);
  });
});

describe('the surface', () => {
  it('never draws more pixels than the screen has, and fewer when asked', () => {
    assert.deepEqual(surfaceFor(400, 800, 9, 3), { w: 400, h: 800, pixelW: 1200, pixelH: 2400 });
    const s = surfaceFor(400, 800, 1.5, 3);
    assert.equal(s.pixelW, 600);
    assert.equal(s.pixelH, 1200);
  });
});
