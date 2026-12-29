import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inviteTokenIn, roomInviteIn, roomInviteLink } from '../domain/roomInvite.ts';

const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('room invite link', () => {
  it('finds the room and the venue in an app link, also inside Expo Go', () => {
    assert.deepEqual(roomInviteIn(`Gel: socialhubmobile://world/join/${ID}?v=beach`), { roomId: ID, venueId: 'beach' });
    assert.deepEqual(roomInviteIn(`exp://u.expo.dev/x?channel-name=preview/--/world/join/${ID}?v=concert-arena`), { roomId: ID, venueId: 'concert-arena' });
  });
  it('fits into the line a list shows', () => {
    for (const venue of ['cafe', 'game-arcade', 'nightclub', 'cinema-hall', 'wedding-hall']) assert.deepEqual(roomInviteIn(roomInviteLink(ID, venue).slice(0, 80)), { roomId: ID, venueId: venue });
  });
  it('ignores everything else', () => {
    assert.equal(roomInviteIn('hello'), null);
    assert.equal(roomInviteIn(`world/join/${ID}`), null);
    assert.equal(roomInviteIn('world/join/123?v=beach'), null);
    assert.equal(roomInviteIn(null), null);
  });
});

describe('pasted group invite', () => {
  it('takes the token out of a link, or takes a bare token', () => {
    assert.equal(inviteTokenIn(' socialhubmobile://chat/join/abc123DEF456ghi789 '), 'abc123DEF456ghi789');
    assert.equal(inviteTokenIn('abc123DEF456ghi789'), 'abc123DEF456ghi789');
    assert.equal(inviteTokenIn('hello'), null);
    assert.equal(inviteTokenIn('https://example.com/x'), null);
  });
});
