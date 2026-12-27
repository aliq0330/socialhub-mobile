import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canBlurBehind, GLASS_INTENSITIES, glassSpec, isGlassIntensity, isGlassSetting, liteGlass, resolveGlassMode, withAlpha, type GlassEnv } from '../glass.ts';

const env = (over: Partial<GlassEnv>): GlassEnv => ({ os: 'ios', nativeGlass: true, reduceTransparency: false, ...over });

describe('resolveGlassMode', () => {
  it('iOS 26+ gets the system glass, older iPhones a blur', () => {
    assert.equal(resolveGlassMode(env({}), 'auto'), 'native');
    assert.equal(resolveGlassMode(env({ nativeGlass: false }), 'auto'), 'blur');
    assert.equal(resolveGlassMode(env({}), 'on'), 'native');
  });
  it('the web blurs, Android stays flat unless glass is switched on', () => {
    assert.equal(resolveGlassMode(env({ os: 'web', nativeGlass: false }), 'auto'), 'blur');
    assert.equal(resolveGlassMode(env({ os: 'android', nativeGlass: false }), 'auto'), 'flat');
    assert.equal(resolveGlassMode(env({ os: 'android', nativeGlass: false }), 'on'), 'blur');
  });
  it('"off" and Reduce Transparency always win', () => {
    for (const os of ['ios', 'android', 'web']) {
      assert.equal(resolveGlassMode(env({ os }), 'off'), 'flat');
      assert.equal(resolveGlassMode(env({ os, reduceTransparency: true }), 'on'), 'flat');
      assert.equal(resolveGlassMode(env({ os, reduceTransparency: true }), 'auto'), 'flat');
    }
  });
  it('an unknown platform is treated like Android (flat)', () => {
    assert.equal(resolveGlassMode(env({ os: 'windows', nativeGlass: false }), 'auto'), 'flat');
  });
});

describe('withAlpha', () => {
  it('turns a 6-digit hex into rgba and clamps the alpha', () => {
    assert.equal(withAlpha('#FFFFFF', 0.5), 'rgba(255, 255, 255, 0.5)');
    assert.equal(withAlpha('#F28C4A', 0), 'rgba(242, 140, 74, 0)');
    assert.equal(withAlpha('#000000', 3), 'rgba(0, 0, 0, 1)');
    assert.equal(withAlpha('#000000', -1), 'rgba(0, 0, 0, 0)');
  });
  it('leaves anything else alone', () => {
    assert.equal(withAlpha('rgba(1, 2, 3, 0.4)', 0.9), 'rgba(1, 2, 3, 0.4)');
    assert.equal(withAlpha('red', 0.9), 'red');
  });
});

describe('glassSpec', () => {
  it('blur gets stronger and denser with the intensity, in both themes', () => {
    for (const dark of [true, false]) {
      const [soft, regular, strong] = GLASS_INTENSITIES.map((i) => glassSpec('blur', i, dark, 'bar'));
      assert.ok(soft!.blur < regular!.blur && regular!.blur < strong!.blur);
      assert.ok(soft!.fillAlpha < regular!.fillAlpha && regular!.fillAlpha < strong!.fillAlpha);
    }
  });
  it('a light theme needs a whiter wash than a dark one to keep dark text readable', () => {
    assert.ok(glassSpec('blur', 'regular', false, 'bar').fillAlpha > glassSpec('blur', 'regular', true, 'bar').fillAlpha);
  });
  it('flat has no blur and is nearly opaque', () => {
    for (const i of GLASS_INTENSITIES) {
      const s = glassSpec('flat', i, true, 'bar');
      assert.equal(s.blur, 0);
      assert.ok(s.fillAlpha >= 0.8 && s.fillAlpha <= 1);
    }
  });
  it('native draws nothing of its own except a readability tint on strong and on sheets', () => {
    const regular = glassSpec('native', 'regular', true, 'bar');
    assert.equal(regular.blur + regular.fillAlpha + regular.edgeAlpha + regular.nativeTintAlpha, 0);
    assert.equal(regular.nativeStyle, 'regular');
    assert.equal(glassSpec('native', 'soft', true, 'control').nativeStyle, 'clear');
    assert.equal(glassSpec('native', 'soft', true, 'sheet').nativeStyle, 'regular');
    assert.ok(glassSpec('native', 'strong', true, 'bar').nativeTintAlpha > 0);
    assert.ok(glassSpec('native', 'regular', true, 'sheet').nativeTintAlpha > 0);
  });
  it('a sheet is never thinner than a normal control', () => {
    assert.ok(glassSpec('blur', 'soft', true, 'sheet').blur >= glassSpec('blur', 'regular', true, 'control').blur);
  });
});

describe('liteGlass', () => {
  it('is off for the flat look and a thin wash otherwise', () => {
    assert.equal(liteGlass('flat', 'regular', true), null);
    for (const mode of ['native', 'blur'] as const) {
      const l = liteGlass(mode, 'regular', true);
      assert.ok(l && l.fillAlpha > 0 && l.fillAlpha < 0.3 && l.edgeAlpha > 0 && l.edgeAlpha <= 1);
    }
  });
  it('follows the intensity', () => {
    assert.ok(liteGlass('blur', 'soft', true)!.fillAlpha < liteGlass('blur', 'strong', true)!.fillAlpha);
  });
});

describe('stored values', () => {
  it('only the known settings are accepted', () => {
    assert.equal(isGlassSetting('auto') && isGlassSetting('on') && isGlassSetting('off'), true);
    assert.equal(isGlassSetting('maybe') || isGlassSetting(null) || isGlassSetting(3), false);
    assert.equal(isGlassIntensity('soft') && isGlassIntensity('regular') && isGlassIntensity('strong'), true);
    assert.equal(isGlassIntensity('max') || isGlassIntensity(undefined), false);
  });
});

import { darkColors, lightColors } from '../colors.ts';

describe('palettes', () => {
  it('both themes define the glass colours as 6-digit hex (withAlpha needs that)', () => {
    for (const c of [darkColors, lightColors]) {
      for (const k of ['glassTint', 'glassFlat', 'glassEdge'] as const) assert.match(c[k], /^#[0-9a-fA-F]{6}$/, k);
    }
  });
  it('the accent and info colours used by the backdrop are 6-digit hex too', () => {
    for (const c of [darkColors, lightColors]) {
      assert.match(c.primary, /^#[0-9a-fA-F]{6}$/);
      assert.match(c.info, /^#[0-9a-fA-F]{6}$/);
    }
  });
});

describe('canBlurBehind', () => {
  it('an iPhone and the web blur the screen behind a menu; "Reduce Transparency" and Android do not', () => {
    assert.equal(canBlurBehind({ os: 'ios', reduceTransparency: false }), true);
    assert.equal(canBlurBehind({ os: 'web', reduceTransparency: false }), true);
    assert.equal(canBlurBehind({ os: 'ios', reduceTransparency: true }), false);
    assert.equal(canBlurBehind({ os: 'android', reduceTransparency: false }), false);
  });
});
