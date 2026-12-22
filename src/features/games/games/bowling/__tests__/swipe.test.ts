import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSwipe, type Trace } from '../view/swipe.ts';

/** A finger from the ball up the lane: `side` how far it ends beside, `bend` how far the middle of the way bulges out. */
const trace = (side: number, up: number, ms: number, bend = 0): Trace => ({
  place: 0, aspect: 0.6,
  points: Array.from({ length: 13 }, (_, i) => { const k = i / 12; return { x: side * k + bend * Math.sin(Math.PI * k), y: -0.8 + up * k, t: k * ms }; }),
});

test('a straight swipe goes straight, without spin, and a faster one is stronger', () => {
  const slow = readSwipe(trace(0, 0.9, 700), 120, null)!;
  const fast = readSwipe(trace(0, 0.9, 260), 120, null)!;
  assert.deepEqual([fast.aim, fast.spin, fast.x], [0, 0, 120]);
  assert.ok(fast.power > slow.power, `${fast.power} ${slow.power}`);
});

test('the side of the swipe is the side of the ball', () => {
  assert.ok(readSwipe(trace(0.2, 0.9, 300), 0, null)!.aim > 0);
  assert.ok(readSwipe(trace(-0.2, 0.9, 300), 0, null)!.aim < 0);
});

test('a swipe that bulges to the right hooks to the left, and the buttons win over the bend', () => {
  const right = readSwipe(trace(0, 0.9, 300, 0.15), 0, null)!;
  const left = readSwipe(trace(0, 0.9, 300, -0.15), 0, null)!;
  assert.ok(right.spin < 0 && left.spin > 0, `${right.spin} ${left.spin}`);
  assert.ok(right.aim > 0 && left.aim < 0);
  assert.equal(readSwipe(trace(0, 0.9, 300, 0.15), 0, 400)!.spin, 400);
});

test('a tap or a swipe down is no throw, and nothing leaves the limits of the engine', () => {
  assert.equal(readSwipe(trace(0, 0.02, 80), 0, null), null);
  assert.equal(readSwipe(trace(0, -0.5, 200), 0, null), null);
  const wild = readSwipe(trace(3, 0.6, 20, 2), 0, null)!;
  for (const v of [wild.aim, wild.spin]) assert.ok(Number.isInteger(v) && Math.abs(v) <= 1000);
  assert.ok(wild.power >= 0 && wild.power <= 1000);
});
