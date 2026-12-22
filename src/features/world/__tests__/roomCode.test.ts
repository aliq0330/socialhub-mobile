import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { roomCodeIn, typedRoomCode } from '../engine/roomCode.ts';

describe('room join codes', () => {
  it('keeps only letters and digits while typing', () => {
    assert.equal(typedRoomCode('k7p-2 ab9'), 'K7P2AB');
    assert.equal(typedRoomCode('?!'), '');
  });

  it('finds the code in a pasted code, link or share message', () => {
    assert.equal(roomCodeIn('k7p2ab'), 'K7P2AB');
    assert.equal(roomCodeIn(' K7P 2AB '), 'K7P2AB');
    assert.equal(roomCodeIn('socialhub://world/code?c=K7P2AB'), 'K7P2AB');
    assert.equal(roomCodeIn('Odama katıl. Kod: K7P2AB\nsocialhub://world/code?c=K7P2AB'), 'K7P2AB');
    assert.equal(roomCodeIn('Join my room. Code: k7p2ab'), 'K7P2AB');
  });

  it('does not invent a code from ordinary text', () => {
    assert.equal(roomCodeIn('see you tonight'), null);
    assert.equal(roomCodeIn('https://example.com'), null);
    assert.equal(roomCodeIn(''), null);
  });
});
