import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { mapConversation, mapInvite, mapMessage, mapMessagePage, mapReceipts } from '../domain/mappers.ts';
import { extractMentionNames, resolveMentions, splitMentions } from '../domain/mentions.ts';
import { ROLE_PERMISSIONS, assignableRoles, can, outranks } from '../domain/permissions.ts';
import { REACTION_EMOJIS, applyReactionDelta, sortReactions, toggleMine } from '../domain/reactions.ts';
import { activeTypers, applyTyping, pruneTyping, shouldSendTyping } from '../domain/typing.ts';
import { messageTypeForMime, storageExtension, validateFile, validateOutgoing } from '../domain/validation.ts';
import { confirmedStatus, highestSeq, lowestSeq, markStatus, mergeMessages, startsGroup, startsNewDay } from '../domain/messageList.ts';
import type { ChatMessage } from '../types/index.ts';

function msg(over: Partial<ChatMessage> & { id: string }): ChatMessage {
  return {
    clientId: over.id,
    seq: null,
    conversationId: 'c1',
    sender: { id: 'u1', username: 'u1', displayName: null, avatarUrl: null },
    type: 'text',
    content: 'hi',
    replyTo: null,
    attachments: [],
    reactions: [],
    createdAt: '2026-06-01T10:00:00.000Z',
    editedAt: null,
    deletedAt: null,
    pinnedAt: null,
    system: null,
    status: 'sent',
    ...over,
  };
}

describe('role matrix mirrors the migration', () => {
  const sql = readFileSync(new URL('../../../../supabase/migrations/20260601000000_chat_core.sql', import.meta.url), 'utf8');
  const block = sql.slice(sql.indexOf('-- MATRIX-BEGIN'), sql.indexOf('-- MATRIX-END'));
  const tuples = [...block.matchAll(/\('(group|community)',\s*'(\w+)',\s*'(\w+)'\)/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}`).sort();

  it('has the same permission tuples as the SQL', () => {
    const local: string[] = [];
    for (const scope of ['group', 'community'] as const) {
      for (const [role, perms] of Object.entries(ROLE_PERMISSIONS[scope])) for (const p of perms) local.push(`${scope}:${role}:${p}`);
    }
    assert.ok(tuples.length > 30, 'the matrix was found in the migration');
    assert.deepEqual(local.sort(), tuples);
  });
  it('plain members hold no permission', () => {
    assert.equal(can('group', 'member', 'edit_info'), false);
    assert.equal(can('community', 'member', 'manage_channels'), false);
    assert.equal(can('community', null, 'manage_channels'), false);
  });
  it('rank rules', () => {
    assert.equal(outranks('admin', 'moderator'), true);
    assert.equal(outranks('admin', 'admin'), false);
    assert.equal(outranks('moderator', 'owner'), false);
    assert.deepEqual(assignableRoles('group', 'owner'), ['admin', 'moderator', 'member']);
    assert.deepEqual(assignableRoles('group', 'admin'), []);
  });
});

describe('message list', () => {
  it('orders by seq, then unconfirmed by time', () => {
    const list = mergeMessages([], [
      msg({ id: 'c', seq: null, createdAt: '2026-06-01T10:02:00.000Z' }),
      msg({ id: 'b', seq: 2 }),
      msg({ id: 'a', seq: 1 }),
      msg({ id: 'd', seq: null, createdAt: '2026-06-01T10:03:00.000Z' }),
    ]);
    assert.deepEqual(list.map((m) => m.id), ['a', 'b', 'c', 'd']);
  });
  it('never makes a duplicate when the same message arrives twice', () => {
    const once = mergeMessages([], [msg({ id: 'a', seq: 1 })]);
    const twice = mergeMessages(once, [msg({ id: 'a', seq: 1, content: 'edited' })]);
    assert.equal(twice.length, 1);
    assert.equal(twice[0]?.content, 'edited');
  });
  it('replaces the optimistic copy with the confirmed one (same id) and not the other way round', () => {
    const optimistic = msg({ id: 'x', seq: null, status: 'sending' });
    const confirmed = msg({ id: 'x', seq: 7, status: 'sent' });
    const merged = mergeMessages([optimistic], [confirmed]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.seq, 7);
    const late = mergeMessages(merged, [optimistic]);
    assert.equal(late[0]?.seq, 7);
    assert.equal(late[0]?.status, 'sent');
  });
  it('keeps known reactions when a confirmed copy carries none', () => {
    const known = msg({ id: 'a', seq: 1, reactions: [{ emoji: '👍', count: 1, mine: true }] });
    assert.equal(mergeMessages([known], [msg({ id: 'a', seq: 1 })])[0]?.reactions.length, 1);
  });
  it('tracks the cursors', () => {
    const list = [msg({ id: 'a', seq: 5 }), msg({ id: 'b', seq: 9 }), msg({ id: 'c', seq: null })];
    assert.equal(highestSeq(list), 9);
    assert.equal(lowestSeq(list), 5);
    assert.equal(highestSeq([msg({ id: 'c' })]), null);
  });
  it('marks a failed send without touching others', () => {
    const list = markStatus([msg({ id: 'a', status: 'sending' }), msg({ id: 'b' })], 'a', 'failed');
    assert.deepEqual(list.map((m) => m.status), ['failed', 'sent']);
  });
  it('read/delivered status never claims read when a pointer is hidden', () => {
    assert.equal(confirmedStatus(5, { readUpTo: [5, 9], deliveredUpTo: [9, 9] }), 'read');
    assert.equal(confirmedStatus(5, { readUpTo: [5, null], deliveredUpTo: [9, 9] }), 'delivered');
    assert.equal(confirmedStatus(5, { readUpTo: [4, 9], deliveredUpTo: [5, 9] }), 'delivered');
    assert.equal(confirmedStatus(5, { readUpTo: [], deliveredUpTo: [] }), 'sent');
    assert.equal(confirmedStatus(5, { readUpTo: [null], deliveredUpTo: [null] }), 'sent');
  });
  it('groups and day separators', () => {
    const list = [
      msg({ id: 'a', seq: 1, createdAt: '2026-06-01T10:00:00.000Z' }),
      msg({ id: 'b', seq: 2, createdAt: '2026-06-01T10:01:00.000Z' }),
      msg({ id: 'c', seq: 3, createdAt: '2026-06-01T10:30:00.000Z' }),
      msg({ id: 'd', seq: 4, createdAt: '2026-06-01T10:31:00.000Z', sender: { id: 'u2', username: 'u2', displayName: null, avatarUrl: null } }),
      msg({ id: 'e', seq: 5, createdAt: '2026-06-03T10:31:00.000Z', sender: { id: 'u2', username: 'u2', displayName: null, avatarUrl: null } }),
    ];
    assert.deepEqual(list.map((_, i) => startsGroup(list, i)), [true, false, true, true, true]);
    assert.equal(startsNewDay(list, 0), true);
    assert.equal(startsNewDay(list, 1), false);
    assert.equal(startsNewDay(list, 4), true);
  });
});

describe('reactions', () => {
  it('toggling twice returns to the start and never goes below zero', () => {
    const on = toggleMine([], '👍');
    assert.deepEqual(on, [{ emoji: '👍', count: 1, mine: true }]);
    assert.deepEqual(toggleMine(on, '👍'), []);
  });
  it('adds to an existing count and keeps one entry per emoji', () => {
    const list = toggleMine([{ emoji: '🔥', count: 3, mine: false }], '🔥');
    assert.deepEqual(list, [{ emoji: '🔥', count: 4, mine: true }]);
  });
  it('applies another person\'s reaction as a delta', () => {
    const added = applyReactionDelta([{ emoji: '👍', count: 1, mine: true }], '👍', true);
    assert.deepEqual(added, [{ emoji: '👍', count: 2, mine: true }]);
    assert.deepEqual(applyReactionDelta([], '🔥', true), [{ emoji: '🔥', count: 1, mine: false }]);
    assert.deepEqual(applyReactionDelta([{ emoji: '🔥', count: 1, mine: false }], '🔥', false), []);
    assert.deepEqual(applyReactionDelta([{ emoji: '🔥', count: 2, mine: true }], '🔥', false), [{ emoji: '🔥', count: 1, mine: true }]);
    assert.deepEqual(applyReactionDelta([], '🔥', false), []);
  });
  it('sorts in product order', () => {
    const sorted = sortReactions([{ emoji: '🔥', count: 1, mine: false }, { emoji: '❤️', count: 1, mine: false }]);
    assert.deepEqual(sorted.map((r) => r.emoji), ['❤️', '🔥']);
    assert.equal(REACTION_EMOJIS.length, 15);
  });
});

describe('mentions', () => {
  it('extracts names, ignoring e-mail like text and duplicates', () => {
    assert.deepEqual(extractMentionNames('hi @Maya and @maya, mail me a@b.com @x.'), ['maya']);
  });
  it('resolves only members', () => {
    assert.deepEqual(resolveMentions('@kai @ghost', [{ userId: 'u-kai', username: 'Kai' }]), ['u-kai']);
  });
  it('splits text for highlighting', () => {
    assert.deepEqual(splitMentions('yo @kai!'), [{ text: 'yo ', mention: false }, { text: '@kai', mention: true }, { text: '!', mention: false }]);
  });
});

describe('typing state', () => {
  it('expires on its own and clears on stop', () => {
    let s = applyTyping({}, 'u2', true, 1000);
    assert.deepEqual(activeTypers(s, 2000), ['u2']);
    assert.deepEqual(activeTypers(s, 6000), []);
    assert.deepEqual(pruneTyping(s, 6000), {});
    s = applyTyping(s, 'u2', false, 1500);
    assert.deepEqual(activeTypers(s, 1600), []);
  });
  it('throttles sends', () => {
    assert.equal(shouldSendTyping(null, 100), true);
    assert.equal(shouldSendTyping(100, 1000), false);
    assert.equal(shouldSendTyping(100, 3000), true);
  });
});

describe('validation', () => {
  it('accepts the supported types and rejects others', () => {
    assert.equal(validateFile('image', { mime: 'image/jpeg', size: 1000 }), null);
    assert.equal(validateFile('image', { mime: 'image/gif', size: 1000 }), 'unsupported_type');
    assert.equal(validateFile('file', { mime: 'application/x-msdownload', size: 10 }), 'unsupported_type');
    assert.equal(validateFile('image', { mime: 'image/png', size: 16 * 1024 * 1024 }), 'file_too_large');
    assert.equal(validateFile('video', { mime: 'video/mp4', size: 49 * 1024 * 1024 }), null);
    assert.equal(validateFile('audio', { mime: 'audio/mp4', size: 0 }), 'empty_file');
  });
  it('chooses the message type from the MIME type', () => {
    assert.equal(messageTypeForMime('video/quicktime'), 'video');
    assert.equal(messageTypeForMime('application/pdf'), 'file');
    assert.equal(messageTypeForMime('application/x-sh'), null);
  });
  it('checks outgoing messages', () => {
    assert.equal(validateOutgoing('text', '   '), 'empty');
    assert.equal(validateOutgoing('text', 'a'.repeat(4001)), 'too_long');
    assert.equal(validateOutgoing('text', 'ok'), null);
    assert.equal(validateOutgoing('image', null, []), 'no_file');
  });
  it('builds a safe storage extension', () => {
    assert.equal(storageExtension('photo.JPG', 'image/jpeg'), 'jpg');
    assert.equal(storageExtension('noext', 'image/png'), 'png');
    assert.equal(storageExtension('a.b/../x', 'application/octet-stream'), 'bin');
  });
});

describe('mapping server json', () => {
  it('maps a message and its reply preview', () => {
    const m = mapMessage({
      id: 'm1', seq: '12', conversation_id: 'c1', type: 'image', content: null,
      sender: { id: 'u1', username: 'maya', display_name: 'Maya', avatar_url: null },
      reply_to: { id: 'm0', seq: 11, type: 'text', deleted: false, content: 'hello', sender_name: 'Kai' },
      attachments: [{ id: 'a1', bucket: 'chat-images', path: 'c1/u1/x.jpg', name: 'x.jpg', mime: 'image/jpeg', size: 10, width: 4, height: 3 }],
      reactions: [{ emoji: '👍', count: 2, mine: true }], created_at: '2026-06-01T10:00:00Z',
    });
    assert.equal(m.seq, 12);
    assert.equal(m.clientId, 'm1');
    assert.equal(m.status, 'sent');
    assert.equal(m.attachments[0]?.bucket, 'chat-images');
    assert.equal(m.replyTo?.senderName, 'Kai');
    assert.equal(m.reactions[0]?.mine, true);
  });
  it('reads a system message from its metadata', () => {
    const m = mapMessage({ id: 's1', seq: 2, type: 'system', content: null, sender: { id: 'u1' }, metadata: { event: 'role_assigned', target_id: 'u2', role: 'admin' } });
    assert.deepEqual(m.system, { event: 'role_assigned', actorId: 'u1', targetId: 'u2', role: 'admin', title: null });
    assert.equal(mapMessage({ id: 'm', type: 'text' }).system, null);
  });
  it('never trusts unknown values', () => {
    const m = mapMessage({ id: 'm1', type: 'weird', seq: 'x' });
    assert.equal(m.type, 'text');
    assert.equal(m.seq, null);
    assert.deepEqual(mapMessagePage(null), { items: [], hasMore: false });
  });
  it('maps the conversation list, online from last seen', () => {
    const now = Date.parse('2026-06-01T10:00:00Z');
    const c = mapConversation({ id: 'c', type: 'direct', title: 'Maya', other_last_seen: '2026-06-01T09:59:30Z', unread_count: '3', is_pinned: true, my_role: 'owner' }, now);
    assert.equal(c.online, true);
    assert.equal(c.unreadCount, 3);
    assert.equal(c.isPinned, true);
    assert.equal(mapConversation({ id: 'c', other_last_seen: '2026-06-01T09:00:00Z' }, now).online, false);
  });
  it('maps receipts and invites', () => {
    const r = mapReceipts([{ user_id: 'u2', last_delivered_seq: 9, last_read_seq: null }]);
    assert.deepEqual(r, { readUpTo: { u2: null }, deliveredUpTo: { u2: 9 } });
    assert.equal(mapInvite({ id: 'i', max_uses: 5, use_count: 2 }).usesLeft, 3);
    assert.equal(mapInvite({ id: 'i', max_uses: null }).usesLeft, null);
  });
});

describe('game invite messages', () => {
  it('maps a shared game room and keeps old types safe', () => {
    const m = mapMessage({ id: 'm1', seq: 3, conversation_id: 'c', type: 'game_invite', content: 'Quiz night', metadata: { room_id: 'r1', game_id: 'trivia' } });
    assert.equal(m.type, 'game_invite');
    assert.deepEqual(m.gameInvite, { roomId: 'r1', gameId: 'trivia' });
    assert.equal(m.system, null);
    assert.equal(mapMessage({ id: 'm2', type: 'game_invite', metadata: {} }).gameInvite, null, 'deleted invites (metadata wiped) have no card');
    assert.equal(mapMessage({ id: 'm3', type: 'text', content: 'hi', metadata: { room_id: 'r1', game_id: 'trivia' } }).gameInvite, null);
  });

  it('a game invite can never be sent as a file or an outgoing message type', () => {
    assert.equal(validateFile('game_invite', { mime: 'image/png', size: 10 }), 'unsupported_type');
  });
});
