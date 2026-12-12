import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { impactVolume, mixChanged, mixSound, revs, SILENT, type SoundSample } from '../mix.ts';

const CRUISE: SoundSample = { speed: 30, maxSpeed: 60, throttle: 1, slip: 0, drifting: false, braking: false, grounded: true, nitroOn: false, live: true };

describe('racing sound mix', () => {
  it('is silent when the race is not live', () => {
    assert.deepEqual(mixSound({ ...CRUISE, live: false }), SILENT);
  });

  it('revs climb through each gear and drop at the shift', () => {
    assert.equal(revs(0), 0);
    assert.ok(revs(0.15) > 0.9, 'first gear revs out');
    assert.ok(revs(0.17) < revs(0.15), 'the shift drops the revs');
    for (let v = 0; v <= 1.2; v += 0.01) {
      const r = revs(v);
      assert.ok(r >= 0 && r <= 1, `revs ${r} at ${v}`);
    }
  });

  it('keeps the engine rate inside what iOS plays (0.5 to 2) at any speed', () => {
    for (let speed = -20; speed <= 100; speed += 0.5) {
      for (const nitroOn of [false, true]) {
        const m = mixSound({ ...CRUISE, speed, nitroOn });
        assert.ok(m.engineRate >= 0.5 && m.engineRate <= 2, `rate ${m.engineRate}`);
        assert.ok(m.engineVolume > 0 && m.engineVolume <= 1);
      }
    }
  });

  it('gas makes the engine louder; in the air the revs follow the throttle', () => {
    assert.ok(mixSound(CRUISE).engineVolume > mixSound({ ...CRUISE, throttle: 0 }).engineVolume);
    assert.ok(mixSound({ ...CRUISE, grounded: false }).engineRate > mixSound({ ...CRUISE, grounded: false, throttle: 0 }).engineRate);
  });

  it('tyres squeal only when sliding (or braking hard) at speed, never in the air', () => {
    assert.equal(mixSound(CRUISE).skidVolume, 0);
    assert.ok(mixSound({ ...CRUISE, drifting: true }).skidVolume > 0.5);
    assert.ok(mixSound({ ...CRUISE, slip: 0.4 }).skidVolume > 0.3);
    assert.ok(mixSound({ ...CRUISE, braking: true }).skidVolume > 0);
    assert.equal(mixSound({ ...CRUISE, drifting: true, speed: 3 }).skidVolume, 0, 'too slow');
    assert.equal(mixSound({ ...CRUISE, drifting: true, grounded: false }).skidVolume, 0, 'in the air');
  });

  it('nitro has its own loop and lifts the engine', () => {
    assert.equal(mixSound(CRUISE).nitroVolume, 0);
    const n = mixSound({ ...CRUISE, nitroOn: true });
    assert.ok(n.nitroVolume > 0);
    assert.ok(n.engineRate > mixSound(CRUISE).engineRate);
  });

  it('soft touches make no crash sound; hard hits are louder, up to full', () => {
    assert.equal(impactVolume(1), 0);
    assert.ok(impactVolume(5) > 0);
    assert.ok(impactVolume(15) > impactVolume(5));
    assert.equal(impactVolume(100), 1);
  });

  it('sends a new mix to the players only when it changed audibly', () => {
    const a = mixSound(CRUISE);
    assert.equal(mixChanged(a, { ...a, engineRate: a.engineRate + 0.005 }), false);
    assert.equal(mixChanged(a, { ...a, engineRate: a.engineRate + 0.1 }), true);
    assert.equal(mixChanged(a, mixSound({ ...CRUISE, nitroOn: true })), true);
  });
});
