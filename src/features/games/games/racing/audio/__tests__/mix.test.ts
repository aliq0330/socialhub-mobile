import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENGINE_LAYERS, engineLayers, gearbox, impactVolume, mixChanged, mixSound, revs, SILENT, type SoundMix, type SoundSample } from '../mix.ts';

const CRUISE: SoundSample = { speed: 30, maxSpeed: 60, throttle: 1, slip: 0, drifting: false, braking: false, grounded: true, nitroOn: false, live: true };

/** Loudness of all engine layers together (equal power), and the firing rate they sound at. */
const loud = (m: SoundMix) => Math.hypot(...m.engine.map((l) => l.volume));
const pitch = (m: SoundMix) => {
  let i = 0;
  m.engine.forEach((l, k) => l.volume > m.engine[i]!.volume && (i = k));
  return m.engine[i]!.rate * ENGINE_LAYERS[i]!;
};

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
        for (const l of m.engine) assert.ok(l.rate >= 0.5 && l.rate <= 2 && l.volume >= 0 && l.volume <= 1, `rate ${l.rate} volume ${l.volume}`);
        assert.ok(loud(m) > 0.3, `engine audible at ${speed}`);
      }
    }
  });

  it('gas makes the engine louder; in the air the revs follow the throttle', () => {
    assert.ok(loud(mixSound(CRUISE)) > loud(mixSound({ ...CRUISE, throttle: 0 })));
    assert.ok(pitch(mixSound({ ...CRUISE, grounded: false })) > pitch(mixSound({ ...CRUISE, grounded: false, throttle: 0 })));
  });

  it('tyres squeal only when sliding (or braking hard) at speed, never in the air', () => {
    assert.equal(mixSound(CRUISE).skidVolume, 0);
    assert.ok(mixSound({ ...CRUISE, drifting: true }).skidVolume > 0.5);
    assert.ok(mixSound({ ...CRUISE, slip: 0.4 }).skidVolume > 0.3);
    assert.ok(mixSound({ ...CRUISE, braking: true }).skidVolume > 0);
    assert.equal(mixSound({ ...CRUISE, drifting: true, speed: 3 }).skidVolume, 0, 'too slow');
    assert.equal(mixSound({ ...CRUISE, drifting: true, grounded: false }).skidVolume, 0, 'in the air');
  });

  it('the world is heard best at the start line; a tunnel shuts it out and sounds itself; water and rain only where they are', () => {
    const stand = mixSound({ ...CRUISE, speed: 0 });
    assert.ok(stand.worldVolume > mixSound({ ...CRUISE, speed: 60 }).worldVolume && mixSound({ ...CRUISE, speed: 60 }).worldVolume > 0.2);
    assert.deepEqual([stand.waterVolume, stand.rainVolume, stand.tunnelVolume], [0, 0, 0]);
    const out = mixSound({ ...CRUISE, water: 1, rain: true });
    const roof = mixSound({ ...CRUISE, water: 1, rain: true, tunnel: 1 });
    assert.ok(out.waterVolume > 0.5 && out.rainVolume > 0.3);
    assert.ok(roof.worldVolume < out.worldVolume * 0.2 && roof.waterVolume < 0.1 && roof.rainVolume < 0.1 && roof.tunnelVolume > 0.4);
    const half = mixSound({ ...CRUISE, tunnel: 0.5 });
    assert.ok(half.tunnelVolume > 0 && half.tunnelVolume < roof.tunnelVolume, 'fades over, no switch');
  });

  it('nitro has its own loop and lifts the engine', () => {
    assert.equal(mixSound(CRUISE).nitroVolume, 0);
    const n = mixSound({ ...CRUISE, nitroOn: true });
    assert.ok(n.nitroVolume > 0);
    assert.ok(pitch(n) > pitch(mixSound(CRUISE)));
  });

  it('soft touches make no crash sound; hard hits are louder, up to full', () => {
    assert.equal(impactVolume(1), 0);
    assert.ok(impactVolume(5) > 0);
    assert.ok(impactVolume(15) > impactVolume(5));
    assert.equal(impactVolume(100), 1);
  });

  it('sends a new mix to the players only when it changed audibly', () => {
    const a = mixSound(CRUISE);
    assert.equal(mixChanged(a, { ...a, engine: a.engine.map((l) => ({ ...l, rate: l.rate + 0.005 })) }), false);
    assert.equal(mixChanged(a, { ...a, engine: a.engine.map((l) => ({ ...l, rate: l.rate + 0.1 })) }), true);
    assert.equal(mixChanged(a, mixSound({ ...CRUISE, nitroOn: true })), true);
  });

  it('blends at most two engine layers, keeps the loudness and never bends a layer far from its own pitch', () => {
    for (let hz = 30; hz <= 280; hz += 1) {
      const l = engineLayers(hz, 0.8);
      const on = l.filter((x) => x.volume > 0);
      assert.ok(on.length >= 1 && on.length <= 2, `${on.length} layers at ${hz}`);
      assert.ok(Math.abs(Math.hypot(...l.map((x) => x.volume)) - 0.8) < 0.02, `loudness at ${hz}`);
      for (const x of on) assert.ok(x.rate > 0.4 && x.rate < 2.31, `rate ${x.rate} at ${hz}`);
    }
  });

  it('shifts up one gear at a time as the car gets faster', () => {
    let last = 1;
    for (let v = 0; v <= 1.2; v += 0.005) {
      const g = gearbox(v).gear;
      assert.ok(g === last || g === last + 1, `gear ${last} to ${g}`);
      last = g;
    }
    assert.equal(last, 6);
  });

  it('the electric car has a motor and no engine; wind grows with speed', () => {
    const ev = mixSound({ ...CRUISE, vehicleId: 'pulse_e' });
    assert.ok(ev.motor.volume > 0 && loud(ev) === 0);
    assert.equal(mixSound(CRUISE).motor.volume, 0);
    assert.equal(mixSound({ ...CRUISE, speed: 10 }).windVolume, 0);
    assert.ok(mixSound({ ...CRUISE, speed: 60 }).windVolume > mixSound({ ...CRUISE, speed: 35 }).windVolume);
  });
});
