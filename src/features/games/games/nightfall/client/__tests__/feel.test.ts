import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LOW_HP, createFeel } from '../feel.ts';
import { PRESET_PIXELS, QUALITY_PRESETS, applyPreset, defaultSettings, devicePreset, sanitizeSettings } from '../settingsModel.ts';

const run = (f: ReturnType<typeof createFeel>, seconds: number, hp = 100, dt = 1 / 60) => {
  let beats = 0;
  for (let t = 0; t < seconds; t += dt) if (f.step(dt, t, hp, true)) beats++;
  return beats;
};

describe('NIGHTFALL feel', () => {
  it('a hit reddens the side it came from and fades', () => {
    const f = createFeel();
    f.hit(40, Math.PI / 2); // from the left
    assert.ok(f.dirX < -0.5 && Math.abs(f.dirY) < 0.2);
    f.step(1 / 60, 0, 60, true);
    assert.ok(f.hurt > 0.6);
    run(f, 3);
    assert.equal(f.hurt, 0);
    assert.ok(Math.abs(f.pitch) < 0.002 && Math.abs(f.roll) < 0.002, 'the head comes back to rest');
  });
  it('the camera stays within bounds and finite, also at a low frame rate', () => {
    const f = createFeel();
    for (let i = 0; i < 60; i++) {
      f.hit(100, i);
      f.explosion(1, true);
      f.shot(1.6);
      f.landed(20);
      f.step(0.1, i * 0.1, 5, true);
      for (const v of [f.pitch, f.yaw, f.roll]) assert.ok(Number.isFinite(v) && Math.abs(v) <= 0.131);
      assert.ok(f.fov >= -5 && f.fov <= 8);
      assert.ok(f.white <= 1 && f.hurt <= 1);
    }
  });
  it('the heart beats only when health is low, faster the lower it is', () => {
    assert.equal(run(createFeel(), 5, LOW_HP + 1), 0);
    const some = run(createFeel(), 10, LOW_HP);
    const more = run(createFeel(), 10, 5);
    assert.ok(some >= 8 && more > some);
    const dead = createFeel();
    for (let i = 0; i < 300; i++) assert.equal(dead.step(1 / 60, i / 60, 0, false), false);
  });
  it('a far explosion does nothing, a close one blinds and dulls the ears for a while', () => {
    const f = createFeel();
    assert.equal(f.explosion(60, false), false);
    assert.equal(f.white, 0);
    assert.equal(f.explosion(2, false), true);
    assert.ok(f.white > 0.5 && f.hearing < 0.5);
    run(f, 4);
    assert.ok(f.white === 0 && f.hearing === 1);
  });
});

describe('NIGHTFALL settings added with the new look', () => {
  it('settings saved before keep their values and get the new ones', () => {
    const old = JSON.parse(JSON.stringify(defaultSettings('ios'))) as { audio: Record<string, unknown>; gameplay: Record<string, unknown>; graphics: Record<string, unknown> };
    delete old.audio.music;
    delete old.gameplay.haptics;
    delete old.graphics.brightness;
    delete old.graphics.effects;
    old.audio.master = 0.3;
    const s = sanitizeSettings(old);
    assert.equal(s.audio.master, 0.3);
    assert.equal(s.audio.music, 0.6);
    assert.equal(s.gameplay.haptics, true);
    assert.equal(s.graphics.brightness, 0.5);
    assert.equal(s.graphics.effects, defaultSettings('ios').graphics.effects);
  });
  it('broken values fall back; a preset keeps the chosen brightness', () => {
    const s = sanitizeSettings({ audio: { music: 9 }, graphics: { brightness: 'x' }, gameplay: { haptics: 1 } });
    assert.equal(s.audio.music, 1);
    assert.equal(s.graphics.brightness, 0.5);
    assert.equal(s.gameplay.haptics, true);
    const g = applyPreset({ ...s.graphics, brightness: 0.8 }, 'low');
    assert.equal(g.brightness, 0.8);
    assert.equal(g.effects, false, 'weak phones do without the finishing pass');
  });
  it('the picture follows the phone until somebody chooses one', () => {
    assert.deepEqual((['weak', 'middle', 'strong'] as const).map((p) => devicePreset('ios', 3_000_000, p)), ['verylow', 'low', 'medium']);
    assert.equal(devicePreset('web', 2_000_000, 'weak'), 'high');
    assert.equal(defaultSettings('ios').graphics.byPhone, true);
    // Before the flag every iPhone got Medium: that was nobody's choice. High, Ultra and Custom were.
    const before = (preset: string) => sanitizeSettings({ graphics: { ...applyPreset(defaultSettings('ios').graphics, 'medium'), preset, byPhone: undefined } }).graphics.byPhone;
    assert.deepEqual(['medium', 'low', 'verylow', 'high', 'ultra', 'custom'].map(before), [true, true, true, false, false, false]);
    assert.equal(sanitizeSettings({ graphics: { preset: 'medium', byPhone: false } }).graphics.byPhone, false);
  });
  it('a lower preset never has more pixels', () => {
    const most = QUALITY_PRESETS.map((p) => PRESET_PIXELS[p] ?? Infinity);
    for (let i = 1; i < most.length; i += 1) assert.ok(most[i]! < most[i - 1]!);
  });
});
