import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { CLUB_STAGE } from '../../../engine/layouts/nightclub.ts';
import { createDanceLights, jetAge, NOZZLES } from '../danceLights.ts';

describe('lights and smoke of the dance floor', () => {
  it('blows the smoke out of the nozzles that stand in the hall', () => {
    const scene = readFileSync(new URL('../../../../../../tools/venues/scenes/nightclub.py', import.meta.url), 'utf8');
    assert.ok(scene.includes('smoke=(1.4, 3.2)'));
    assert.deepEqual(NOZZLES.map((n) => n.x), [-3.2, -1.4, 1.4, 3.2]);
    assert.ok(NOZZLES.every((n) => Math.abs(n.z - (CLUB_STAGE.front + 0.16)) < 1e-9));
  });
  it('lets the smoke go when hands go up, three times when the hall goes wild, and by itself only with a DJ', () => {
    const mood = { colors: ['#fff'], bpm: 120, beatAt: 0, energy: 0.8, fog: false };
    assert.equal(jetAge({ ...mood, energy: 0.3 }, 32_500), Infinity);
    assert.ok(Math.abs(jetAge(mood, 32_500) - 0.5) < 1e-6);
    assert.ok(Math.abs(jetAge({ ...mood, energy: 0.3, handsAt: 1000 }, 1800) - 0.8) < 1e-6);
    assert.ok(Math.abs(jetAge({ ...mood, energy: 0.3, wildAt: 0 }, 4000) - 0.6) < 1e-6);
  });
  it('hangs nothing in the air on old phones, and rests without music', () => {
    const lights = createDanceLights();
    const mood = { colors: ['#ff0000', '#0000ff'], bpm: 120, beatAt: 0, energy: 1, fog: true, handsAt: 0 };
    const drawn = () => lights.root.children.filter((c) => c.visible).length;
    for (let i = 0; i < 40; i += 1) lights.update(mood, 1000, 0.1);
    const full = drawn();
    lights.update(mood, 1000, 0.1, true);
    assert.equal(full - drawn(), 6 + 1 + 1);
    for (let i = 0; i < 80; i += 1) lights.update(null, 1000, 0.1);
    assert.equal(lights.root.visible, false);
    lights.dispose();
  });
});
