import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cos, sin } from '../../../kit/physics/num.ts';
import { CUSHIONS, HALF_X, HALF_Z, MOUTHS, R, TURN, play, setTable, strike, type Layout } from '../engine/physics.ts';

const table = (cue: [number, number], ...rest: [number, number][]): Layout => [cue, ...rest];
const shot = (deg: number, power: number, top = 0, side = 0) => ({ angle: Math.round((((deg % 360) + 360) % 360) * (TURN / 360)), power, top, side });

describe('pool: physics', () => {
  it('has its own sine that is right', () => { for (let a = -20; a < 20; a += 0.0137) { assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-8); assert.ok(Math.abs(cos(a) - Math.cos(a)) < 1e-8); } });
  it('stun, follow and draw do what the names say', () => {
    const at = (top: number) => { const t = setTable(table([-0.3, 0], [0, 0])); strike(t, shot(0, 45, top)); while (!t.hits.length && t.step()); const from = t.t; while (t.t < from + 0.4 && t.step()); return t.balls[0]!.x; };
    const [draw, stun, follow] = [at(-90), at(-15), at(60)];
    assert.ok(draw! < -0.15 && Math.abs(stun! + 2 * R) < 0.08 && follow! > 0.1, `${draw} ${stun} ${follow}`);
  });
  it('a cut ball leaves along the line of the centres', () => {
    const t = setTable(table([-0.4, 0], [0, R]));
    strike(t, shot(0, 40));
    while (t.balls[1]!.vx === 0 && t.step());
    const b = t.balls[1]!;
    // Contact when the centres are 2R apart and R off the line: 30 degrees.
    assert.ok(Math.abs(Math.atan2(b.vz, b.vx) * 57.2958 - 30) < 1.2, String(Math.atan2(b.vz, b.vx) * 57.2958));
  });
  it('balls bounce off the cushions and stay on the table', () => {
    const r = play(table([0, 0]), shot(37, 80));
    assert.ok(r.hits.filter((h) => h.kind === 'cushion').length >= 3);
    for (let i = 0; i < 300; i += 1) {
      const p = play(table([-0.3, 0.2], [0.3, 0.1], [0.5, -0.2], [0.62, 0.3]), shot(i * 1.2, 20 + (i % 9) * 10, (i % 5) * 40 - 80, (i % 7) * 30 - 90));
      for (const x of p.layout) if (x) assert.ok(Math.abs(x[0]) <= HALF_X + 0.02 && Math.abs(x[1]) <= HALF_Z + 0.02, `${i} ${x}`);
      assert.ok(p.time < 25, `${i} ${p.time}`);
      const on = p.layout.filter((x) => x) as [number, number][];
      for (const [k, a] of on.entries()) for (const b of on.slice(k + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 2 * R - 0.002, `${i} overlap`);
    }
  });
  it('a ball played straight at a pocket falls, one played at the jaw does not', () => {
    for (const p of MOUTHS) {
      const d = Math.atan2(p.z, p.x) * 57.2958;
      for (const power of [35, 55, 80]) assert.ok(play(table([0, 0]), shot(d, power)).hits.some((h) => h.kind === 'pocket'), `${d} ${power}`);
    }
    assert.ok(!play(table([-0.9, 0]), shot(Math.atan2(HALF_Z, 0.9 - 0.11) * 57.2958, 30)).hits.some((h) => h.kind === 'pocket' && h.t < 1));
  });
  it('side spin changes the way off a cushion', () => {
    const z = (side: number) => { const t = setTable(table([0.4, 0])); strike(t, shot(90 + 180, 40, 0, side)); while (!t.hits.length && t.step()); for (let i = 0; i < 40; i += 1) t.step(); return t.balls[0]!.x; };
    assert.ok(Math.abs(z(80) - z(-80)) > 0.02);
  });
  it('is quick and always the same', () => {
    const from = performance.now();
    const a = play(table([-0.6, 0.1], [0.6, 0], [0.65, 0.03], [0.65, -0.03], [0.7, 0], [0.7, 0.06], [0.7, -0.06]), shot(-5, 100));
    assert.ok(performance.now() - from < 120);
    assert.deepEqual(a, play(table([-0.6, 0.1], [0.6, 0], [0.65, 0.03], [0.65, -0.03], [0.7, 0], [0.7, 0.06], [0.7, -0.06]), shot(-5, 100)));
    assert.equal(CUSHIONS.length, 18);
  });
});
