import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { attachedIn, contactMessage, mapLink, mapPoll, placeMessage, pollReady, tapVote, withVote } from '../domain/attached.ts';
import { mapMessage } from '../domain/mappers.ts';

describe('cards made in the chat', () => {
  it('a place goes there and back, rounded to about ten metres', () => {
    const m = placeMessage(41.008238, 28.978359);
    assert.deepEqual(m, { content: '📍 41.0082, 28.9784', meta: { place: [41.0082, 28.9784] } });
    assert.deepEqual(attachedIn(m.meta), { kind: 'place', lat: 41.0082, lng: 28.9784 });
    assert.match(mapLink('android', 41, 28), /^geo:41,28/);
    assert.match(mapLink('ios', 41, 28), /^https:\/\/maps\.apple\.com/);
  });

  it('a person goes by the username', () => {
    assert.deepEqual(attachedIn(contactMessage({ username: 'ada', displayName: 'Ada' }).meta), { kind: 'contact', username: 'ada' });
    assert.equal(contactMessage({ username: 'ada', displayName: null }).content, '👤 @ada');
  });

  it('strange metadata is no card', () => {
    for (const x of [null, 5, {}, { place: [91, 0] }, { place: ['41', 28] }, { place: [1] }, { place: [Number.NaN, 0] }, { contact: 'a b' }, { contact: '../x' }, { contact: 4 }, { poll: '1' }, { sticker: 'dance' }]) assert.equal(attachedIn(x), null);
  });

  it('a game and a gift carry only their number: the rest comes from the server', () => {
    assert.deepEqual(attachedIn({ chat_game: 4, game_id: 'hoops' }), { kind: 'game', version: 4, gameId: 'hoops' });
    assert.deepEqual(attachedIn({ gift: 2 }), { kind: 'gift', version: 2 });
    for (const x of [{ chat_game: 1 }, { chat_game: '1', game_id: 'hoops' }, { chat_game: 1, game_id: '../x' }, { gift: true }]) assert.equal(attachedIn(x), null);
  });

  it('is read from a text message only, and gone with a deleted one', () => {
    const raw = { id: 'm', type: 'text', content: 'x', metadata: { poll: 3 } };
    assert.deepEqual(mapMessage(raw).attached, { kind: 'poll', version: 3 });
    assert.equal(mapMessage({ ...raw, type: 'image' }).attached, null);
    assert.equal(mapMessage({ ...raw, content: null, metadata: {} }).attached, null);
  });
});

describe('polls', () => {
  const poll = mapPoll({ question: 'q', options: ['a', 'b', 'c'], counts: [2, 1, 0], voters: 3, mine: [1], multiple: false, closed: false, can_close: true });

  it('reads the state', () => {
    assert.deepEqual(poll.options, [{ text: 'a', votes: 2, mine: true }, { text: 'b', votes: 1, mine: false }, { text: 'c', votes: 0, mine: false }]);
    assert.deepEqual(mapPoll(null), { question: '', options: [], multiple: false, closed: false, canClose: false, voters: 0 });
  });

  it('a tap chooses, changes or takes back', () => {
    assert.deepEqual(tapVote(poll, 1), [2]);
    assert.deepEqual(tapVote(poll, 0), []);
    assert.deepEqual(tapVote({ ...poll, multiple: true }, 2), [1, 3]);
  });

  it('shows my vote before the server answers', () => {
    const moved = withVote(poll, [2]);
    assert.deepEqual([moved.voters, moved.options.map((o) => o.votes)], [3, [1, 2, 0]]);
    assert.deepEqual([withVote(poll, []).voters, withVote(moved, [2, 3]).voters], [2, 3]);
  });

  it('is ready with a question and two different answers', () => {
    assert.deepEqual(pollReady(' Ne  zaman? ', ['Cuma ', '', 'Pazar']), { question: 'Ne zaman?', options: ['Cuma', 'Pazar'] });
    for (const [q, o] of [['', ['a', 'b']], ['q', ['a']], ['q', ['a', 'A ']], ['q', ['a', 'x'.repeat(81)]], ['x'.repeat(201), ['a', 'b']]] as const) assert.equal(pollReady(q, o), null);
  });
});
