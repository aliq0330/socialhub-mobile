import assert from 'node:assert/strict';
import { test } from 'node:test';

import { belongsIn, changeConversation, putConversations } from '../domain/conversationList.ts';
import { mapConversation } from '../domain/mappers.ts';
import { isUnread, unreadConversations } from '../domain/unread.ts';
import { MockChatService } from '../services/mock/mockChatService.ts';

const row = (id: string, more: object = {}) => mapConversation({ id, type: 'direct', title: id, sort_at: '2026-12-29T10:00:00Z', ...more });

test('a chat I marked myself is unread, without a number', () => {
  const c = row('a', { marked_unread: true });
  assert.equal(c.unreadCount, 0);
  assert.ok(isUnread(c) && belongsIn('unread', c));
  assert.equal(unreadConversations([c, row('b'), { ...c, isMuted: true }]), 1);
  assert.equal(isUnread(row('old database')), false);
});

test('marking puts it into the loaded list of unread ones; reading leaves it there until the list is opened again', () => {
  const data = { pages: [{ items: [row('a', { marked_unread: true })], next: null }], pageParams: [null] };
  const read = changeConversation(data, 'unread', 'a', { unreadCount: 0, markedUnread: false })!;
  assert.deepEqual(read.pages[0]!.items.map((c) => [c.id, isUnread(c)]), [['a', false]]);
});

test('a deleted chat leaves the list, the others stay', () => {
  const data = { pages: [{ items: [row('b'), row('a')], next: null }], pageParams: [null] };
  assert.deepEqual(putConversations(data, 'all', ['a'], [])!.pages[0]!.items.map((c) => c.id), ['b']);
});

test('demo chats: clear keeps the row, delete takes it out, unread is taken off by reading', async () => {
  const chat = new MockChatService();
  const ids = async () => { const r = await chat.conversationPage('all', ''); return r.ok ? r.value.items : []; };
  assert.ok((await chat.clear('demo-c-maya', false)).ok);
  const cleared = (await ids()).find((c) => c.id === 'demo-c-maya')!;
  assert.deepEqual([cleared.lastMessagePreview, cleared.unreadCount], [null, 0]);
  const page = await chat.listMessages('demo-c-maya');
  assert.ok(page.ok && page.value.items.length === 0);
  assert.ok((await chat.markUnread('demo-c-maya')).ok);
  assert.ok(isUnread((await ids()).find((c) => c.id === 'demo-c-maya')!));
  assert.ok((await chat.markRead('demo-c-maya', 1)).ok);
  assert.equal(isUnread((await ids()).find((c) => c.id === 'demo-c-maya')!), false);
  assert.ok((await chat.clear('demo-c-maya', true)).ok);
  assert.deepEqual((await ids()).map((c) => c.id), ['demo-c-weekend']);
});
