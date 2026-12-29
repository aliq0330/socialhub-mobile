import assert from 'node:assert/strict';
import { it } from 'node:test';

import type { RenderState } from '../../engine/worldEngine.ts';
import { QUICK_MS, readable, RESTING_MS, screenDue, WALKING_MS } from '../screenPace.ts';

const person = (o: object = {}) => ({ userId: 'a', x: 0, z: 0, rot: 0, movement: 'idle', animation: 'idle', seatId: null, ...o });
const state = (self: object = {}, o: object = {}) => ({ self: person(self), others: [person({ userId: 'b' })], nearbyInteraction: null, nearbySeatId: null, seats: [{ id: 's', status: 'free' }], connection: 'connected', ended: null, ...o }) as unknown as RenderState;

it('steps and turns are nothing the buttons show; seats, movements and people are', () => {
  const still = readable(state());
  assert.equal(readable(state({ x: 3, z: 1, rot: 2 })), still);
  for (const s of [state({ movement: 'sit' }), state({}, { nearbySeatId: 's' }), state({}, { others: [] }), state({}, { seats: [{ id: 's', status: 'taken' }] }), state({}, { connection: 'offline' }), state({ animation: 'dance' })]) assert.notEqual(readable(s), still);
});
it('the screen is worked out at once for a change, a few times a second while walking and once a second at rest', () => {
  assert.ok(screenDue(QUICK_MS, true, false) && !screenDue(QUICK_MS, false, true));
  assert.ok(screenDue(WALKING_MS, false, true) && !screenDue(WALKING_MS, false, false));
  assert.ok(screenDue(RESTING_MS, false, false));
});
