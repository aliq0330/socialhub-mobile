import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as T from 'three';

import { chaseDistance, createChaseCamera, upright } from '../chaseCamera.ts';

/** Drives a car straight ahead (speeding up to `top`) and gives the camera's distance behind it over time. */
function follow(top: number, nitroFrom = Infinity): number[] {
  const cam = new T.PerspectiveCamera(58, 2, 0.1, 500);
  const chase = createChaseCamera(cam);
  const out: number[] = [];
  let z = 0,
    speed = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const t = i / 60;
    speed = Math.min(top, speed + 17 / 60);
    z += speed / 60;
    chase.update({ x: 0, y: 0, z, heading: 0, speed, vx: 0, vz: speed, yawRate: 0, drifting: false, nitroOn: t > nitroFrom, grounded: true }, 1 / 60, t);
    out.push(z - cam.position.z);
  }
  return out;
}

describe('chase camera', () => {
  it('stays close to the car at every speed (it used to fall back by 5 to 6 m)', () => {
    const d = follow(68);
    const slow = d[10]!;
    for (const x of d) assert.ok(x > 5 && x < slow + 0.7, `distance ${x}`);
  });
  it('nitro pushes it back only a little', () => {
    const d = follow(80, 6);
    assert.ok(Math.max(...d) < 6.4, `${Math.max(...d)}`);
  });
  it('the distance grows by less than half a metre up to top speed', () => {
    assert.ok(chaseDistance(68, 0) - chaseDistance(0, 0) < 0.5);
  });
  it('an upright phone gets the wider view, a wide screen does not', () => {
    assert.equal(upright(2.16), 0);
    assert.ok(upright(0.46) > 0.95);
  });
});
