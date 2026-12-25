import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sprintZone, SPRINT_LOCK_PULL, SPRINT_LOCK_SIDE, SPRINT_SHOW_PULL } from '../../../../shared/venue/sprintLock.ts';

describe('sprint lock zones', () => {
  it('a resting or small movement shows nothing', () => {
    assert.equal(sprintZone(0, 0), 'none');
    assert.equal(sprintZone(0, -(SPRINT_SHOW_PULL - 1)), 'none');
    assert.equal(sprintZone(0, 40), 'none', 'pulling down never shows the target');
  });

  it('pulling up shows the target, a sideways pull does not', () => {
    assert.equal(sprintZone(0, -SPRINT_SHOW_PULL), 'show');
    assert.equal(sprintZone(10, -50), 'show');
    assert.equal(sprintZone(60, -40), 'none', 'more sideways than up is walking sideways');
    assert.equal(sprintZone(-40, -30), 'none');
  });

  it('reaching the target arms the lock; a thumb too far to the side does not', () => {
    assert.equal(sprintZone(0, -SPRINT_LOCK_PULL), 'armed');
    assert.equal(sprintZone(SPRINT_LOCK_SIDE, -(SPRINT_LOCK_PULL + 20)), 'armed');
    assert.equal(sprintZone(-SPRINT_LOCK_SIDE, -(SPRINT_LOCK_PULL + 20)), 'armed');
    assert.equal(sprintZone(SPRINT_LOCK_SIDE + 1, -(SPRINT_LOCK_PULL + 20)), 'show', 'wide of the target: still the show zone, not armed');
    assert.equal(sprintZone(0, -(SPRINT_LOCK_PULL - 1)), 'show');
  });

  it('the arming zone lies inside the show zone, so the target is visible before it arms (straight-up pulls)', () => {
    assert.ok(SPRINT_SHOW_PULL < SPRINT_LOCK_PULL);
    for (let y = SPRINT_SHOW_PULL; y <= 200; y += 5) for (let x = -Math.min(SPRINT_LOCK_SIDE, y - 1); x <= Math.min(SPRINT_LOCK_SIDE, y - 1); x += 4) assert.notEqual(sprintZone(x, -y), 'none', `${x},${-y}`);
  });
});
