import assert from 'node:assert/strict';
import { it } from 'node:test';

import { mayTalk, newerSeats, readSeats, seatRow, tapOnFree, voiceStamp, type RoomSeats } from '../seats.ts';

const person = (id: string, more: object = {}) => ({ id, username: id, display_name: '', avatar_url: null, ...more });
const raw = (o: object = {}) => ({
  rev: 3, seats: 4, free: true, locked: [4], hush: false, cap: 12, owner: 'own', host: 'own', watch: { on: true, max: 28, chat: true }, inside: 5, watchers: 2, ceremony: false, helpers: ['help'],
  seated: [person('own', { n: 1, muted: false }), person('ann', { n: 2, muted: false })], hands: [person('cem')], ...o,
});
const seats = (o: object = {}): RoomSeats => readSeats(raw(o))!;

it('reads the answer and refuses anything else', () => {
  assert.equal(readSeats(null), null);
  assert.equal(readSeats({ what: 'seats' }), null);
  assert.deepEqual(seats().seated[1], { id: 'ann', username: 'ann', name: 'ann', avatarUrl: null, n: 2, muted: false });
  assert.equal(newerSeats(seats({ rev: 9 }), seats({ rev: 8 }))!.rev, 9);
  assert.equal(newerSeats(null, seats())!.rev, 3);
});

it('shows taken, free and locked seats, and one beyond the number until it is left', () => {
  assert.deepEqual(seatRow(seats()).map((s) => s.state), ['taken', 'taken', 'free', 'locked']);
  const less = seatRow(seats({ seats: 2, locked: [], seated: [person('own', { n: 1 }), person('ann', { n: 5 })] }));
  assert.deepEqual(less.map((s) => s.n), [1, 2, 5]);
});

it('says what a tap on an empty seat does', () => {
  assert.equal(tapOnFree(seats(), 'x', 3), 'take');
  assert.equal(tapOnFree(seats({ free: false }), 'x', 3), 'ask');
  assert.equal(tapOnFree(seats({ free: false }), 'cem', 3), 'asked');
  assert.equal(tapOnFree(seats({ free: false }), 'help', 3), 'take');
  assert.equal(tapOnFree(seats(), 'x', 3, true), 'reserved');
  assert.equal(tapOnFree(seats(), 'x', 5, true), 'take');
});

it('knows who may be heard', () => {
  assert.equal(mayTalk(null, 'ann'), false);
  assert.equal(mayTalk(seats(), 'ann'), true);
  assert.equal(mayTalk(seats(), 'cem'), false);
  assert.equal(mayTalk(seats({ hush: true }), 'ann'), false);
  assert.equal(mayTalk(seats({ hush: true }), 'own'), false);
  assert.equal(mayTalk(seats({ seated: [person('ann', { n: 2, muted: true })] }), 'ann'), false);
  assert.equal(mayTalk(seats({ ceremony: true, seated: [person('ann', { n: 5 })] }), 'ann'), false);
  assert.equal(mayTalk(seats({ ceremony: true, seated: [person('ann', { n: 3 })] }), 'ann'), true);
  assert.equal(mayTalk(seats({ seats: 0, seated: [] }), 'ann'), true);
  assert.notEqual(voiceStamp(seats(), 'ann'), voiceStamp(seats({ hush: true }), 'ann'));
  assert.equal(voiceStamp(seats(), 'cem'), voiceStamp(seats({ hush: true }), 'cem'));
});
