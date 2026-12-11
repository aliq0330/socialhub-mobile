import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RING_FAR, RING_NEAR, ringStyle, seatAt, SEAT_TAP_RADIUS } from '../seatSpots.ts';

describe('seat rings', () => {
  it('free seats are green, taken ones red and dimmer, reserved ones amber; your own seat has no ring', () => {
    const free = ringStyle('free', 2);
    const taken = ringStyle('taken', 2);
    const reserved = ringStyle('reserved', 2);
    assert.notEqual(free.color, taken.color);
    assert.notEqual(free.color, reserved.color);
    assert.ok(taken.alpha < free.alpha && taken.alpha > 0);
    assert.equal(ringStyle('yours', 1).alpha, 0);
  });

  it('fades with the distance: full up to RING_NEAR, gone from RING_FAR', () => {
    assert.equal(ringStyle('free', RING_NEAR).alpha, 0.9);
    assert.equal(ringStyle('free', RING_FAR).alpha, 0);
    const mid = ringStyle('free', (RING_NEAR + RING_FAR) / 2).alpha;
    assert.ok(mid > 0 && mid < 0.9);
    assert.equal(ringStyle('free', Number.NaN).alpha, 0);
  });
});

describe('tapping a seat', () => {
  // two seats: a chair (cushion at y 100, ring at y 150) at x 100, and another at x 200
  const spots = [
    { id: 'a', x: 100, y: 100, x2: 100, y2: 150 },
    { id: 'b', x: 200, y: 100, x2: 200, y2: 150 },
  ];

  it('picks a seat when the tap is on its cushion, on its ring or between the two', () => {
    assert.equal(seatAt(spots, 104, 103), 'a');
    assert.equal(seatAt(spots, 100, 150), 'a');
    assert.equal(seatAt(spots, 106, 125), 'a');
    assert.equal(seatAt(spots, 196, 160), 'b');
  });

  it('picks the closer of two seats', () => {
    assert.equal(seatAt(spots, 125, 125), 'a');
    assert.equal(seatAt(spots, 175, 125), 'b');
  });

  it('misses when nothing is near, and an empty list never matches', () => {
    assert.equal(seatAt(spots, 150, 125, 20), null);
    assert.equal(seatAt(spots, 100 + SEAT_TAP_RADIUS + 5, 90), null);
    assert.equal(seatAt([], 0, 0), null);
  });

  it('copes with a seat whose chair and ring are on the same pixel', () => {
    assert.equal(seatAt([{ id: 'c', x: 50, y: 50, x2: 50, y2: 50 }], 60, 50), 'c');
  });
});
