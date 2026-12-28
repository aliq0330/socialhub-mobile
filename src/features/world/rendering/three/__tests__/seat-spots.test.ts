import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { seatAt, SEAT_TAP_RADIUS } from '../seatSpots.ts';

describe('tapping a seat', () => {
  // two seats: a chair (cushion at y 100, floor at y 150) at x 100, and another at x 200
  const spots = [
    { id: 'a', x: 100, y: 100, x2: 100, y2: 150 },
    { id: 'b', x: 200, y: 100, x2: 200, y2: 150 },
  ];

  it('picks a seat when the tap is on its cushion, at its foot or between the two', () => {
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

  it('copes with a seat whose chair and floor are on the same pixel', () => {
    assert.equal(seatAt([{ id: 'c', x: 50, y: 50, x2: 50, y2: 50 }], 60, 50), 'c');
  });
});
