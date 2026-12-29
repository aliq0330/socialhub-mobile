import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FULL_DETAIL_COUNT, FULL_DETAIL_RANGE, chooseDetail } from '../../../../../shared/venue/camera.ts';
import { QUALITY_PROFILES, SETTLE_WINDOWS, SLOW_WINDOWS, SMOOTH_WINDOWS, createAutoQuality, createPilot, pictureDue, profileFor, surfaceScale, surfaceSize, targetFps } from '../quality.ts';

describe('quality profiles', () => {
  it('MEDIUM: 30 fps cap, 8 avatars within 14 m, seats within 22 m, two pixels per point', () => {
    const m = QUALITY_PROFILES.medium;
    assert.equal(m.frameMs, 33);
    assert.equal(m.fullDetailCount, FULL_DETAIL_COUNT);
    assert.equal(m.fullDetailRange, FULL_DETAIL_RANGE);
    assert.equal(m.seatTapRange, 22);
    assert.equal(m.pixelRatio, 2);
  });
  it('VERY LOW < LOW < MEDIUM < HIGH on every knob', () => {
    const { verylow, low, medium, high } = QUALITY_PROFILES;
    for (const k of ['fullDetailCount', 'fullDetailRange', 'seatTapRange', 'pixelRatio'] as const) {
      assert.ok(verylow[k] < low[k] && low[k] < medium[k] && medium[k] < high[k], k);
    }
    assert.ok(verylow.maxPixels < low.maxPixels && low.maxPixels < medium.maxPixels && medium.maxPixels < high.maxPixels);
    assert.ok(targetFps(low) >= 30 && targetFps(medium) >= 30 && targetFps(high) >= 60);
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
  it('no phone or tablet draws more pixels than its level allows', () => {
    for (const p of Object.values(QUALITY_PROFILES)) {
      for (const [w, h, ratio] of [[393, 852, 3], [430, 932, 3], [1024, 1366, 2], [800, 1280, 2.5]] as const) {
        const s = surfaceSize(p, w, h, ratio);
        assert.ok(s.pixelW * s.pixelH <= p.maxPixels * 1.01, `${p.level} ${w}x${h}`);
      }
    }
    // a desktop window keeps its own pixels
    assert.equal(surfaceSize(QUALITY_PROFILES.high, 2560, 1440, 1, false).pixelW, 2560);
  });
  it('the promised pictures a second really come, on 60 and 120 Hz screens with uneven ticks', () => {
    for (const p of Object.values(QUALITY_PROFILES)) {
      for (const hz of [60, 120]) {
        let last = 0;
        let drawn = 0;
        for (let i = 1; i <= hz * 20; i++) {
          const now = (i * 1000) / hz + (i % 2 ? 0.8 : -0.8);
          if (!pictureDue(p, now - last)) continue;
          last = now;
          drawn += 1;
        }
        const want = p.level === 'high' ? 60 : 30;
        assert.ok(Math.abs(drawn / 20 - want) < 1.5, `${p.level} at ${hz} Hz: ${drawn / 20}`);
      }
    }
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
    const lowFine = { fps: 30, drawMs: 3 };
    assert.equal(run(a, lowFine, SETTLE_WINDOWS + SMOOTH_WINDOWS - 1), null);
    assert.equal(a.sample(lowFine), 'medium');
    run(a, fine, 200);
    assert.equal(a.level(), 'medium');
  });
  it('a level that was too much twice is not tried a third time', () => {
    const a = createAutoQuality();
    run(a, slow, SETTLE_WINDOWS + SLOW_WINDOWS);
    run(a, fine, SETTLE_WINDOWS + SMOOTH_WINDOWS);
    assert.equal(a.level(), 'medium');
    run(a, slow, SETTLE_WINDOWS + SLOW_WINDOWS);
    run(a, fine, 500);
    assert.equal(a.level(), 'low');
  });
  it('ignores empty samples', () => {
    const a = createAutoQuality();
    assert.equal(a.sample({ fps: 0, drawMs: 0 }), null);
    assert.equal(a.sample({ fps: Number.NaN, drawMs: 1 }), null);
  });
});

describe('the level of a visit', () => {
  const feed = (p: ReturnType<typeof createPilot>, fps: number, n: number) => {
    for (let i = 0; i < n; i++) p.sample({ fps, drawMs: 4 });
  };
  it('a level chosen by hand is where it starts and the most it gets, and it goes down when the phone cannot carry it', () => {
    const p = createPilot('high');
    assert.equal(p.profile().level, 'high');
    feed(p, 44, SETTLE_WINDOWS + SLOW_WINDOWS); // what the wedding hall ran at on an iPhone 14 Pro (2026-12-28)
    assert.equal(p.profile().level, 'medium');
    const low = createPilot('low');
    feed(low, 30, 500);
    assert.equal(low.profile().level, 'low');
  });
  it('a memory warning lowers it for the rest of the visit; a new choice begins again', () => {
    const p = createPilot('high');
    assert.equal(p.drop(), 'medium');
    feed(p, 30, 500);
    assert.equal(p.profile().level, 'medium');
    p.choose('high');
    assert.equal(p.profile().level, 'medium');
    p.choose('low');
    p.choose('high');
    assert.equal(p.profile().level, 'high');
  });
  it('low chosen by hand on an old phone goes on down to very low, and there it stays', () => {
    const p = createPilot('low');
    feed(p, 18, SETTLE_WINDOWS + SLOW_WINDOWS); // an Adreno 610 in a venue room
    assert.equal(p.profile().level, 'verylow');
    feed(p, 18, 100);
    assert.equal(p.profile().level, 'verylow');
    assert.equal(p.drop(), null);
  });
  it('automatic begins low, whatever the phone, and rises to medium when it runs smoothly', () => {
    const p = createPilot('auto');
    assert.equal(p.profile().level, 'low');
    feed(p, 30, SETTLE_WINDOWS + SMOOTH_WINDOWS);
    assert.equal(p.profile().level, 'medium');
    feed(p, 30, 500);
    assert.equal(p.profile().level, 'medium');
  });
  it('the light levels take small pictures and keep who works there as light figures farther off', () => {
    assert.deepEqual((['verylow', 'low', 'medium', 'high'] as const).map((l) => QUALITY_PROFILES[l].spare), [true, true, false, false]);
    assert.ok(QUALITY_PROFILES.verylow.staffRange < QUALITY_PROFILES.medium.staffRange);
  });
  it('a weak phone begins very low on automatic only', () => {
    const a = createPilot('auto');
    a.weakPhone();
    assert.equal(a.profile().level, 'verylow');
    const m = createPilot('medium');
    m.weakPhone();
    assert.equal(m.profile().level, 'medium');
    m.choose('auto');
    assert.equal(m.profile().level, 'verylow');
  });
});
