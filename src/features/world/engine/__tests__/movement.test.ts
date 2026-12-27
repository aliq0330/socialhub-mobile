import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable } from '../layout.ts';
import { MAX_REMOTE_SPEED, RUN_SPEED, WALK_SPEED, createPlayerState, normalizeAngle, shortestAngleDelta, sitDown, standUp, stepPlayer, validateRemoteMove } from '../movement.ts';
import { createBuiltInLayoutRegistry } from '../registry.ts';

const layout = createBuiltInLayoutRegistry().get('cafe')!;
const start = createPlayerState('u1', { x: 0, z: -4.5, rot: 0 });

describe('local movement', () => {
  it('walks and runs at the configured speeds', () => {
    const w = stepPlayer(layout, start, { dx: 0, dz: 1, run: false }, 0.5);
    assert.ok(Math.abs(w.z - start.z - WALK_SPEED * 0.5) < 1e-9);
    assert.equal(w.movement, 'walk');
    const r = stepPlayer(layout, start, { dx: 0, dz: 1, run: true }, 0.5);
    assert.ok(Math.abs(r.z - start.z - RUN_SPEED * 0.5) < 1e-9);
    assert.equal(r.movement, 'run');
  });

  it('clamps joystick magnitude: diagonal input is not faster', () => {
    const d = stepPlayer(layout, start, { dx: 5, dz: 5, run: false }, 1);
    assert.ok(Math.hypot(d.x - start.x, d.z - start.z) <= WALK_SPEED + 1e-9);
  });

  it('idles on a dead-zone input and keeps facing', () => {
    const moving = stepPlayer(layout, start, { dx: 1, dz: 0, run: false }, 0.2);
    const stopped = stepPlayer(layout, moving, { dx: 0.01, dz: 0, run: false }, 0.2);
    assert.equal(stopped.movement, 'idle');
    assert.equal(stopped.rot, moving.rot);
  });

  it('never leaves the bounds or enters a wall, even over many frames', () => {
    let s = start;
    for (let i = 0; i < 600; i += 1) s = stepPlayer(layout, s, { dx: 0.3, dz: 1, run: true }, 1 / 30);
    assert.equal(isWalkable(layout, s.x, s.z), true);
    for (const dir of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
      let t = start;
      for (let i = 0; i < 900; i += 1) t = stepPlayer(layout, t, { dx: dir[0]!, dz: dir[1]!, run: true }, 1 / 30);
      assert.equal(isWalkable(layout, t.x, t.z), true, `dir ${dir}`);
    }
  });

  it('slides along a wall instead of sticking', () => {
    const nearWall = { ...start, x: 0, z: layout.bounds.maxZ - 0.4 - 0.01 };
    const s = stepPlayer(layout, { ...nearWall, z: layout.bounds.minZ + 0.36 }, { dx: 1, dz: -1, run: false }, 0.2);
    assert.ok(s.x > 0, 'moved along x');
  });

  it('survives zero and negative dt', () => {
    assert.equal(stepPlayer(layout, start, { dx: 1, dz: 0, run: false }, 0).x, start.x);
    assert.equal(stepPlayer(layout, start, { dx: 1, dz: 0, run: false }, -1).x, start.x);
  });
});

describe('sit and stand', () => {
  const seat = layout.seats[0]!;
  it('sits on a nearby seat, snaps to it, and stands in front of it', () => {
    const near = { ...start, x: seat.x + 0.5, z: seat.z };
    const r = sitDown(layout, near, new Set())!;
    assert.equal(r.state.movement, 'sit');
    assert.equal(r.state.seatId, seat.id);
    assert.equal(r.state.x, seat.x);
    const up = standUp(layout, r.state);
    assert.equal(up.movement, 'idle');
    assert.equal(isWalkable(layout, up.x, up.z), true);
  });

  it('refuses a taken seat and far away seats', () => {
    const near = { ...start, x: seat.x + 0.2, z: seat.z };
    const other = sitDown(layout, near, new Set([seat.id]));
    assert.ok(!other || other.seat.id !== seat.id);
    assert.equal(sitDown(layout, { ...start, x: 2.5, z: -5.6 }, new Set()), null);
  });

  it('a seated player does not move until standing', () => {
    const sat = sitDown(layout, { ...start, x: seat.x, z: seat.z }, new Set())!.state;
    assert.equal(stepPlayer(layout, sat, { dx: 1, dz: 0, run: true }, 1), sat);
  });
});

describe('remote move validation', () => {
  const ok = { x: 0, z: 0, rot: 0, movement: 'walk' };
  it('accepts plausible movement', () => {
    assert.equal(validateRemoteMove(layout, { x: 0, z: 0 }, { ...ok, x: 0.3 }, 0.1), null);
    assert.equal(validateRemoteMove(layout, null, ok, 1), null);
  });
  it('tolerates the one-metre snap of sitting down or standing up', () => {
    assert.equal(validateRemoteMove(layout, { x: 0, z: 0 }, { ...ok, x: 0.95, movement: 'sit' }, 0.01), null);
  });
  it('rejects NaN, Infinity, unknown states, out-of-bounds, teleports and speed hacks', () => {
    assert.equal(validateRemoteMove(layout, null, { ...ok, x: NaN }, 1), 'not_finite');
    assert.equal(validateRemoteMove(layout, null, { ...ok, z: Infinity }, 1), 'not_finite');
    assert.equal(validateRemoteMove(layout, null, { ...ok, movement: 'fly' }, 1), 'bad_state');
    assert.equal(validateRemoteMove(layout, null, { ...ok, x: 999 }, 1), 'out_of_bounds');
    assert.equal(validateRemoteMove(layout, { x: -3, z: 0 }, { ...ok, x: 4 }, 60), 'teleport');
    assert.equal(validateRemoteMove(layout, { x: 0, z: 0 }, { ...ok, x: 2 }, 0.1), 'too_fast');
    assert.ok(MAX_REMOTE_SPEED > RUN_SPEED);
  });
});

describe('angles', () => {
  it('normalises and takes the short way round', () => {
    assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 1e-9 || Math.abs(normalizeAngle(Math.PI * 3) + Math.PI) < 1e-9);
    assert.ok(Math.abs(shortestAngleDelta(3.0, -3.0) - (2 * Math.PI - 6.0)) < 1e-9);
  });
});
