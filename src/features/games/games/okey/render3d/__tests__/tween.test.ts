import assert from 'node:assert/strict';
import test from 'node:test';

import { FLY_MS, blendQuat, createTweens, easeOut, flightPose, samePose } from '../tween.ts';
import type { Pose } from '../tween.ts';

const ID: Pose['q'] = [0, 0, 0, 1];
const pose = (x: number, y = 0, z = 0, q: Pose['q'] = ID, s = 1): Pose => ({ p: [x, y, z], q, s });
const turnX = (a: number): Pose['q'] => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];

test('tween: ease out starts at 0, ends at 1, never overshoots', () => {
  assert.equal(easeOut(-1), 0);
  assert.equal(easeOut(Number.NaN), 0);
  assert.equal(easeOut(1), 1);
  assert.equal(easeOut(5), 1);
  let last = 0;
  for (let i = 1; i <= 50; i++) { const v = easeOut(i / 50); assert.ok(v >= last && v <= 1); last = v; }
  assert.ok(easeOut(0.5) > 0.5, 'fast start');
});

test('tween: a flight starts at its source, ends exactly at its target, and arcs above the straight line', () => {
  const f = { from: pose(0, 0.1), to: pose(1, 0.1), start: 1000, dur: 400, arc: 0.05 };
  assert.deepEqual(flightPose(f, 900), f.from, 'waits before its start (deal delays)');
  assert.deepEqual(flightPose(f, 1000), f.from);
  assert.deepEqual(flightPose(f, 1400), f.to);
  assert.deepEqual(flightPose(f, 99999), f.to);
  const mid = flightPose(f, 1200);
  assert.ok(mid.p[0] > 0 && mid.p[0] < 1);
  assert.ok(mid.p[1] > 0.1 + 0.04, 'lifted at mid-flight');
});

test('tween: rotations blend along the short way and stay unit length (a flipped indicator passes through standing up)', () => {
  const a = turnX(Math.PI / 2);
  const b = turnX(-Math.PI / 2);
  const mid = blendQuat(a, b, 0.5);
  assert.ok(Math.abs(Math.hypot(...mid) - 1) < 1e-9);
  assert.ok(Math.abs(Math.abs(mid[3]) - 1) < 1e-9, 'half way = no tilt (tile on its edge)');
  // q and -q are the same turn: blending must not swing the long way round
  const neg: Pose['q'] = [-a[0], -a[1], -a[2], -a[3]];
  const m2 = blendQuat(a, neg, 0.5);
  assert.ok(samePose(pose(0, 0, 0, m2), pose(0, 0, 0, a)));
});

test('tween book: a new tile flies from its source, a moved one from where it is drawn, a same target changes nothing', () => {
  const tw = createTweens();
  tw.aim('t1', pose(1), 0, { kind: 'fly', from: pose(0), dur: FLY_MS, arc: 0 });
  assert.ok(tw.busy(0));
  assert.deepEqual(tw.at('t1', 0)!.p, [0, 0, 0]);
  const half = tw.at('t1', FLY_MS / 2)!;
  assert.ok(half.p[0] > 0.5 && half.p[0] < 1);
  // re-aimed at the same target: the flight goes on untouched
  tw.aim('t1', pose(1), FLY_MS / 2, { kind: 'fly', dur: 10, arc: 0 });
  assert.ok(tw.busy(FLY_MS / 2 + 20), 'the original, longer flight still runs');
  // a new target mid-flight: starts from the pose drawn last, not from the old source or the old target
  tw.aim('t1', pose(2), FLY_MS / 2, { kind: 'fly', dur: 100, arc: 0 });
  assert.deepEqual(tw.at('t1', FLY_MS / 2)!.p, half.p);
  assert.deepEqual(tw.at('t1', FLY_MS / 2 + 100)!.p, [2, 0, 0]);
  assert.equal(tw.busy(FLY_MS / 2 + 100), false);
});

test('tween book: snap, settle and drop', () => {
  const tw = createTweens();
  tw.aim('a', pose(1), 0, { kind: 'snap' });
  assert.deepEqual(tw.at('a', 0)!.p, [1, 0, 0]);
  assert.equal(tw.busy(0), false);
  tw.aim('b', pose(3), 0, { kind: 'fly', from: pose(0), dur: 100, arc: 0.1, delay: 50 });
  assert.ok(tw.busy(120), 'a delayed flight is busy until its end');
  tw.settle();
  assert.equal(tw.busy(0), false);
  assert.deepEqual(tw.at('b', 0)!.p, [3, 0, 0]);
  // a new tile without a source just appears
  tw.aim('c', pose(5), 0, { kind: 'fly', dur: 100, arc: 0 });
  assert.equal(tw.busy(0), false);
  tw.drop(new Set(['a']));
  assert.equal(tw.has('a'), true);
  assert.equal(tw.has('b'), false);
  assert.equal(tw.at('c', 0), undefined);
});

test('a tile that lies down in a cell of the 101 cloth changes its shape on the way: from one size to one for each side', () => {
  const tw = createTweens();
  const q = [0, 0, 0, 1] as const;
  tw.aim('t', { p: [0, 0, 0], q: [...q], s: 1 }, 0, { kind: 'snap' });
  tw.aim('t', { p: [1, 0, 0], q: [...q], s: [2, 0.5, 1] }, 0, { kind: 'fly', dur: 100, arc: 0 });
  const mid = tw.at('t', 50)!.s;
  assert.ok(Array.isArray(mid) && mid[0] > 1 && mid[0] < 2 && mid[1] < 1 && mid[1] > 0.5 && mid[2] === 1);
  assert.deepEqual(tw.at('t', 100)!.s, [2, 0.5, 1]);
});
