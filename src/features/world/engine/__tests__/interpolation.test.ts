import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SnapshotBuffer, smoothToward } from '../interpolation.ts';

describe('snapshot interpolation', () => {
  it('returns null with no data and the only snapshot with one', () => {
    const b = new SnapshotBuffer();
    assert.equal(b.sample(1000), null);
    b.push({ at: 0, x: 1, z: 2, rot: 0 });
    assert.deepEqual(b.sample(5000), { x: 1, z: 2, rot: 0 });
  });

  it('blends between two snapshots, rendering 100 ms in the past', () => {
    const b = new SnapshotBuffer({ delayMs: 100 });
    b.push({ at: 1000, x: 0, z: 0, rot: 0 });
    b.push({ at: 1100, x: 1, z: 0, rot: 0 });
    const s = b.sample(1150)!; // t = 1050 → halfway
    assert.ok(Math.abs(s.x - 0.5) < 1e-9);
  });

  it('extrapolates briefly and then stops (no runaway on packet loss)', () => {
    const b = new SnapshotBuffer({ delayMs: 100, maxExtrapolationMs: 200 });
    b.push({ at: 1000, x: 0, z: 0, rot: 0 });
    b.push({ at: 1100, x: 1, z: 0, rot: 0 });
    const soon = b.sample(1300)!; // t=1200, 100 ms past newest
    assert.ok(Math.abs(soon.x - 2) < 1e-9);
    const late = b.sample(10_000)!;
    assert.ok(Math.abs(late.x - 3) < 1e-9, 'capped at 200 ms of extrapolation');
  });

  it('does not overshoot after the player stops (a stopped snapshot is not extrapolated)', () => {
    const b = new SnapshotBuffer({ delayMs: 100, maxExtrapolationMs: 200 });
    b.push({ at: 1000, x: 0, z: 0, rot: 0, moving: true });
    b.push({ at: 1080, x: 0.18, z: 0, rot: 0, moving: false });
    assert.equal(b.sample(1500)!.x, 0.18);
  });

  it('snaps instead of gliding across a large gap', () => {
    const b = new SnapshotBuffer({ delayMs: 0, snapDistance: 4 });
    b.push({ at: 0, x: 0, z: 0, rot: 0 });
    b.push({ at: 100, x: 20, z: 0, rot: 0 });
    assert.equal(b.sample(50)!.x, 20);
  });

  it('turns the short way round the circle', () => {
    const b = new SnapshotBuffer({ delayMs: 0 });
    b.push({ at: 0, x: 0, z: 0, rot: 3.0 });
    b.push({ at: 100, x: 0, z: 0, rot: -3.0 });
    const r = b.sample(50)!.rot;
    assert.ok(Math.abs(Math.abs(r) - Math.PI) < 0.2, `rot ${r}`);
  });

  it('ignores out-of-order snapshots and prunes old ones', () => {
    const b = new SnapshotBuffer({ keepMs: 500 });
    b.push({ at: 1000, x: 1, z: 0, rot: 0 });
    b.push({ at: 900, x: 99, z: 0, rot: 0 });
    assert.equal(b.size, 1);
    for (let i = 0; i < 100; i += 1) b.push({ at: 1000 + i * 100, x: i, z: 0, rot: 0 });
    assert.ok(b.size < 10);
  });

  it('smoothToward converges without overshoot', () => {
    let v = 0;
    for (let i = 0; i < 60; i += 1) {
      v = smoothToward(v, 10, 1 / 60);
      assert.ok(v <= 10);
    }
    assert.ok(v > 9);
  });
});
