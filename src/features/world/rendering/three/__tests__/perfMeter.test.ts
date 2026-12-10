import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createLoadLog, createPerfMeter } from '../perfMeter.ts';

describe('performance meter', () => {
  it('says nothing until it has two frames', () => {
    const m = createPerfMeter();
    assert.equal(m.take(), null);
    m.frame(1000, 4);
    assert.equal(m.take(), null);
  });

  it('computes fps, the worst gap and the average draw time of a window', () => {
    const m = createPerfMeter();
    // 4 frames at 33 ms and one stall of 200 ms
    let t = 1000;
    m.frame(t, 5);
    for (const gap of [33, 33, 200, 33, 33]) {
      t += gap;
      m.frame(t, 5);
    }
    const s = m.take()!;
    assert.equal(Math.round(s.worstMs), 200);
    assert.equal(s.drawMs, 5);
    assert.ok(Math.abs(s.fps - (5 * 1000) / 332) < 0.001);
  });

  it('starts a fresh window after take, without losing the frame in between', () => {
    const m = createPerfMeter();
    m.frame(1000, 2);
    m.frame(1033, 2);
    assert.ok(m.take());
    assert.equal(m.take(), null);
    m.frame(1066, 6);
    const s = m.take()!;
    assert.equal(Math.round(s.fps), 30); // the gap to the last frame of the old window still counts
    assert.equal(s.worstMs, 33);
  });
});

describe('avatar load log', () => {
  it('summarises load times and ignores nonsense', () => {
    const l = createLoadLog();
    assert.deepEqual(l.summary(), { count: 0, lastMs: 0, avgMs: 0, maxMs: 0 });
    l.add(1200);
    l.add(400);
    l.add(Number.NaN);
    l.add(-5);
    assert.deepEqual(l.summary(), { count: 2, lastMs: 400, avgMs: 800, maxMs: 1200 });
  });
});
