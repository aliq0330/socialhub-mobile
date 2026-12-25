import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { changeConversation, conversationCursor, putConversations, type ConversationPages } from '../domain/conversationList.ts';
import { mergeReceipts } from '../domain/messageList.ts';
import type { Conversation } from '../types/index.ts';

const chat = (id: string, minute: number, extra: Partial<Conversation> = {}): Conversation => ({
  id, type: 'direct', title: id, avatarUrl: null, avatarPath: null, memberCount: 2, otherUserId: null, otherUsername: null,
  lastMessageAt: `2026-12-25T10:${String(minute).padStart(2, '0')}:00.5+00:00`, sortAt: `2026-12-25T10:${String(minute).padStart(2, '0')}:00.5+00:00`,
  lastMessageSeq: 1, lastMessageType: 'text', lastMessagePreview: null, lastMessageSenderId: null, unreadCount: 0, isMuted: false, isPinned: false, archivedAt: null, blocked: false, online: false, myRole: null, ...extra,
});
/** p (pinned), e, d | c, b ; next page starts after b. */
const loaded = (more = true): ConversationPages => ({
  pages: [
    { items: [chat('p', 1, { isPinned: true }), chat('e', 50), chat('d', 40)], next: conversationCursor(chat('d', 40)) },
    { items: [chat('c', 30), chat('b', 20)], next: more ? conversationCursor(chat('b', 20)) : null },
  ],
  pageParams: [null, null],
});
const ids = (d: ConversationPages | undefined) => d?.pages.map((p) => p.items.map((c) => c.id).join('')).join('|');

describe('the chat list after a hint', () => {
  it('moves the chat with a new message under the pinned ones', () => {
    assert.equal(ids(putConversations(loaded(), 'all', ['b'], [chat('b', 55)])), 'pbed|c');
  });
  it('adds a new chat, and takes out one I am no longer in', () => {
    assert.equal(ids(putConversations(loaded(), 'all', ['x', 'c'], [chat('x', 45)])), 'pexd|b');
  });
  it('leaves a chat that belongs to a page not loaded yet to that page', () => {
    assert.equal(ids(putConversations(loaded(), 'all', ['old'], [chat('old', 5)])), 'ped|cb');
    assert.equal(ids(putConversations(loaded(false), 'all', ['old'], [chat('old', 5)])), 'ped|cbold');
  });
  it('puts a chat only into the lists it belongs to', () => {
    assert.equal(ids(putConversations(loaded(), 'groups', ['e'], [chat('e', 55)])), 'pd|cb');
    assert.equal(ids(putConversations(loaded(), 'all', ['e'], [chat('e', 50, { archivedAt: 'x' })])), 'pd|cb');
  });
  it('changes only what a search has found already', () => {
    assert.equal(ids(putConversations(loaded(), 'all', ['x', 'c'], [chat('x', 45), chat('c', 59)], true)), 'pced|b');
  });
  it('returns the same data when nothing in it changed', () => {
    const data = loaded();
    assert.equal(putConversations(data, 'all', ['y'], []), data);
    assert.equal(changeConversation(data, 'all', 'y', { unreadCount: 0 }), data);
  });
  it('shows my own change at once: pinned goes up, read stays in the list of unread ones', () => {
    assert.equal(ids(changeConversation(loaded(), 'all', 'c', { isPinned: true })), 'cped|b');
    const read = changeConversation({ pages: [{ items: [chat('a', 1, { unreadCount: 3 })], next: null }], pageParams: [null] }, 'unread', 'a', { unreadCount: 0 });
    assert.equal(ids(read), 'a');
    assert.equal(read?.pages[0]?.items[0]?.unreadCount, 0);
  });
});

it('puts the pointers of one reader over the known ones', () => {
  assert.deepEqual(mergeReceipts({ readUpTo: { a: 1, b: 2 }, deliveredUpTo: { a: 3, b: 3 } }, { readUpTo: { b: null }, deliveredUpTo: { b: 5 } }), { readUpTo: { a: 1, b: null }, deliveredUpTo: { a: 3, b: 5 } });
});
