import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gyroToLook, screenRight, upFromAccel, type Vec3 } from '../gyroMath.ts';

/**
 * Physical cases (device axes: x right of a portrait phone, y to its top, z out of the screen; rates follow the right-hand rule).
 * iOS reads the direction of gravity, so a phone standing in portrait reads y = -1; one lying on its left side (top to the left,
 * landscape with x pointing up) reads x = -1.
 */
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !== ${b}`);
const look = (accel: Vec3, rate: Vec3, ios = true): [number, number] => {
  const up = upFromAccel(accel, ios);
  return gyroToLook(rate, up, screenRight(up, [0, -1, 0]));
};

test('landscape, top of the phone to the left (x up): turning right turns the view right, tilting back looks up', () => {
  const g: Vec3 = [-1, 0, 0];
  // Clockwise seen from above = negative rotation about up (+x).
  let [yaw, pitch] = look(g, [-1, 0, 0]);
  near(yaw, -1); // yaw to the left is positive → negative is right
  near(pitch, 0);
  // Top of the screen (+x) tilts back: positive rotation about the screen's right axis (-y) = negative rate about y.
  [yaw, pitch] = look(g, [0, -1, 0]);
  near(yaw, 0);
  near(pitch, 1);
});

test('landscape, top of the phone to the right (x down): same view directions', () => {
  const g: Vec3 = [1, 0, 0];
  let [yaw, pitch] = look(g, [1, 0, 0]);
  near(yaw, -1);
  near(pitch, 0);
  [yaw, pitch] = look(g, [0, 1, 0]);
  near(yaw, 0);
  near(pitch, 1);
});

test('portrait: turning right and tilting back', () => {
  const g: Vec3 = [0, -1, 0];
  let [yaw, pitch] = look(g, [0, -1, 0]);
  near(yaw, -1);
  near(pitch, 0);
  [yaw, pitch] = look(g, [1, 0, 0]);
  near(yaw, 0);
  near(pitch, 1);
});

test('the symptom from the phone: a turn about the vertical axis never moves the pitch, in either landscape', () => {
  for (const [g, rate] of [[[-1, 0, 0], [-0.8, 0, 0]], [[1, 0, 0], [0.8, 0, 0]]] as Array<[Vec3, Vec3]>) {
    const [yaw, pitch] = look(g, rate);
    near(pitch, 0);
    assert.ok(yaw < 0);
  }
});

test('Android reads the reaction to gravity: the same holding gives the same view rates', () => {
  const [yaw, pitch] = look([1, 0, 0], [-1, 0, 0], false);
  near(yaw, -1);
  near(pitch, 0);
});

test('phone lying flat keeps the last screen axis, no reading gives no direction', () => {
  const up = upFromAccel([0, 0, -1], true);
  assert.deepEqual(screenRight(up, [0, 1, 0]), [0, 1, 0]);
  assert.deepEqual(upFromAccel([0, 0, 0], true), [0, 0, 0]);
});
