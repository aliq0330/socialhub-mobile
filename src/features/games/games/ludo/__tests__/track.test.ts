import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fitDistance } from '../../../kit/stage/frame.ts';
import { HOME, TRACK, YARD } from '../engine/engine.ts';
import { pathOf, spotOf } from '../view/track.ts';

test('the track is one closed ring of 40 different fields, each next to the one before', () => {
  const ring = Array.from({ length: TRACK }, (_, p) => spotOf(0, 0, p));
  assert.equal(new Set(ring.map((s) => `${s.x},${s.z}`)).size, TRACK);
  ring.forEach((s, i) => {
    const n = ring[(i + 1) % TRACK]!;
    assert.equal(Math.abs(s.x - n.x) + Math.abs(s.z - n.z), 1, `${i}`);
  });
});

test('colours share fields the way the rules count them, home rows and yards are their own', () => {
  for (let c = 0; c < 4; c += 1) {
    assert.deepEqual(spotOf(c, 0, 0), spotOf(0, 0, (c * 10) % TRACK));
    const last = spotOf(c, 0, TRACK - 1);
    const first = spotOf(c, 0, TRACK);
    assert.equal(Math.abs(last.x - first.x) + Math.abs(last.z - first.z), 1);
  }
  const own = [0, 1, 2, 3].flatMap((c) => [...Array.from({ length: HOME }, (_, i) => spotOf(c, 0, TRACK + i)), ...[0, 1, 2, 3].map((i) => spotOf(c, i, YARD))]);
  assert.equal(new Set(own.map((s) => `${s.x},${s.z}`)).size, 32);
  assert.equal(pathOf(1, 0, 3, 8).length, 5);
  assert.deepEqual(pathOf(2, 1, 12, YARD), [spotOf(2, 1, YARD)]);
});

test('the camera distance shows every corner', () => {
  const pts = [-6, 6].flatMap((x) => [-6, 6].map((z) => ({ x, y: 0, z })));
  const o = { x: 0, y: 0, z: 0 };
  const straight = fitDistance(pts, o, 0, Math.PI / 2, 60, 1, 0);
  assert.ok(Math.abs(straight - 6 / Math.tan(Math.PI / 6)) < 1e-9);
  assert.ok(fitDistance(pts, o, 0, 1, 60, 0.6, 0) > fitDistance(pts, o, 0, 1, 60, 1, 0));
});
