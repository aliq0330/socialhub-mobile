import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Turner, ease, gait, over, soft } from '../stage/soft.ts';

describe('soft movements', () => {
  it('easing arrives at the same place with quick and slow pictures, and never beyond it', () => {
    let [a, b] = [0, 0];
    for (let i = 0; i < 60; i += 1) a = ease(a, 1, 10, 1 / 60);
    for (let i = 0; i < 15; i += 1) b = ease(b, 1, 10, 1 / 15);
    assert.ok(Math.abs(a - b) < 1e-9);
    assert.ok(ease(0, 1, 10, 5) <= 1);
  });
  it('a layer over another one is seen by exactly its share', () => {
    for (const share of [0, 0.1, 0.5, 0.9]) assert.ok(Math.abs(over(share) / (1 + over(share)) - share) < 1e-9);
    assert.ok(over(1) / (1 + over(1)) > 0.97 && Number.isFinite(over(1)));
    assert.equal(soft(-1), 0); assert.equal(soft(2), 1); assert.equal(soft(0.5), 0.5);
  });
  it('from standing to running there is no jump at any speed, and the shares always make one', () => {
    let last = gait(0, 1.4, 5.4);
    assert.equal(last.idle, 1);
    for (let v = 0; v < 7; v += 0.02) {
      const g = gait(v, 1.4, 5.4);
      assert.ok(Math.abs(g.idle + g.walk + g.run - 1) < 1e-9);
      for (const k of ['idle', 'walk', 'run'] as const) assert.ok(Math.abs(g[k] - last[k]) < 0.06 && g[k] >= 0, `${k} at ${v}`);
      last = g;
    }
    assert.equal(last.run, 1);
    assert.ok(gait(1.4, 1.4, 5.4).walk > 0.95);
  });
  it('a body turns the short way, leans into the bend and stands straight again', () => {
    const t = new Turner();
    t.step(3, 4, 1 / 60);
    assert.equal(t.yaw, 3);
    let most = 0;
    for (let i = 0; i < 12; i += 1) { t.step(-3, 4, 1 / 60); most = Math.max(most, Math.abs(t.lean)); assert.ok(Math.abs(t.yaw) > 2.9, 'over the back, not round the front'); }
    for (let i = 0; i < 20; i += 1) { t.step(-1.5, 4, 1 / 60); most = Math.max(most, Math.abs(t.lean)); }
    assert.ok(most > 0.03 && most <= 0.2);
    for (let i = 0; i < 120; i += 1) t.step(-1.5, 0, 1 / 60);
    assert.ok(Math.abs(t.lean) < 1e-3 && Math.abs(t.pitch) < 1e-3 && Math.abs(t.yaw + 1.5) < 1e-3);
  });
});
