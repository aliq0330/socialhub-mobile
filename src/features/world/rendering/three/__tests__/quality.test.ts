import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FULL_DETAIL_COUNT, FULL_DETAIL_RANGE, chooseDetail } from '../../../../../shared/venue/camera.ts';
import { QUALITY_PROFILES, SETTLE_WINDOWS, SLOW_WINDOWS, SMOOTH_WINDOWS, createAutoQuality, profileFor, surfaceScale, surfaceSize, targetFps } from '../quality.ts';

describe('quality profiles', () => {
  it('MEDIUM: 30 fps cap, 8 avatars within 14 m, seats within 22 m, two pixels per point', () => {
    const m = QUALITY_PROFILES.medium;
    assert.equal(m.frameMs, 33);
    assert.equal(m.fullDetailCount, FULL_DETAIL_COUNT);
    assert.equal(m.fullDetailRange, FULL_DETAIL_RANGE);
    assert.equal(m.seatRingRange, 22);
    assert.equal(m.pixelRatio, 2);
  });
  it('LOW < MEDIUM < HIGH on every knob', () => {
    const { low, medium, high } = QUALITY_PROFILES;
    for (const k of ['fullDetailCount', 'fullDetailRange', 'seatRingRange', 'pixelRatio'] as const) {
      assert.ok(low[k] < medium[k] && medium[k] < high[k], k);
    }
    assert.ok(targetFps(low) < targetFps(medium) && targetFps(medium) < targetFps(high));
  });
  it('the drawing surface is smaller than the screen where the profile asks for fewer pixels, never larger', () => {
    assert.equal(surfaceScale(QUALITY_PROFILES.high, 3), 1);
    assert.equal(surfaceScale(QUALITY_PROFILES.low, 3), 0.5);
    assert.equal(surfaceScale(QUALITY_PROFILES.low, 1), 1);
  });
  it('turning the phone turns the drawing surface: whole points, and the pixels the phone gives them', () => {
    const up = surfaceSize(QUALITY_PROFILES.medium, 393, 852, 3);
    assert.deepEqual(up, { w: 262, h: 568, pixelW: 786, pixelH: 1704 });
    const side = surfaceSize(QUALITY_PROFILES.medium, 852, 393, 3);
    assert.deepEqual([side.pixelW, side.pixelH], [up.pixelH, up.pixelW]);
  });
  it('a fixed choice ignores the automatic level', () => {
    assert.equal(profileFor('high', 'low').level, 'high');
    assert.equal(profileFor('auto', 'low').level, 'low');
  });
  it('the profile limits full-detail avatars', () => {
    const d = new Map(Array.from({ length: 20 }, (_, i) => [`p${i}`, i] as [string, number]));
    assert.equal(chooseDetail(d, QUALITY_PROFILES.low.fullDetailCount, QUALITY_PROFILES.low.fullDetailRange).size, 3);
    assert.equal(chooseDetail(d, QUALITY_PROFILES.high.fullDetailCount, QUALITY_PROFILES.high.fullDetailRange).size, 12);
    assert.deepEqual([...chooseDetail(d, 2, 100)], ['p0', 'p1']);
  });
});

describe('automatic quality', () => {
  const slow = { fps: 15, drawMs: 30 };
  const fine = { fps: 30, drawMs: 4 };
  const run = (a: ReturnType<typeof createAutoQuality>, s: { fps: number; drawMs: number }, n: number) => {
    let last: string | null = null;
    for (let i = 0; i < n; i++) last = a.sample(s) ?? last;
    return last;
  };

  it('waits for the level to settle, then steps down after a few slow seconds', () => {
    const a = createAutoQuality();
    assert.equal(run(a, slow, SETTLE_WINDOWS + SLOW_WINDOWS - 1), null);
    assert.equal(a.sample(slow), 'low');
    assert.equal(a.level(), 'low');
  });
  it('one slow second among fine ones changes nothing', () => {
    const a = createAutoQuality();
    run(a, fine, SETTLE_WINDOWS);
    for (let i = 0; i < 20; i++) {
      a.sample(slow);
      a.sample(fine);
    }
    assert.equal(a.level(), 'medium');
  });
  it('steps back up only after a long smooth stretch and never above its ceiling', () => {
    const a = createAutoQuality('low');
    const lowFine = { fps: 25, drawMs: 3 };
    assert.equal(run(a, lowFine, SETTLE_WINDOWS + SMOOTH_WINDOWS - 1), null);
    assert.equal(a.sample(lowFine), 'medium');
    run(a, fine, 200);
    assert.equal(a.level(), 'medium');
  });
  it('ignores empty samples', () => {
    const a = createAutoQuality();
    assert.equal(a.sample({ fps: 0, drawMs: 0 }), null);
    assert.equal(a.sample({ fps: Number.NaN, drawMs: 1 }), null);
  });
});
