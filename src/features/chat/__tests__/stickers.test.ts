import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

import { en } from '../../../core/i18n/locales/en/index.ts';
import { tr } from '../../../core/i18n/locales/tr/index.ts';
import { mapMessage } from '../domain/mappers.ts';
import { REACTION_EMOJIS } from '../domain/reactions.ts';
import { stickerById, stickerForEmoji, STICKERS } from '../domain/stickers.ts';
import { unreadConversations } from '../domain/unread.ts';

const root = new URL('../../../../', import.meta.url);

describe('stickers', () => {
  it('each have a sheet in both sizes, a name in both languages and their own emoji', () => {
    for (const { id } of STICKERS) {
      for (const file of [`${id}.webp`, `${id}-s.webp`]) {
        const url = new URL(`assets/art/stickers/${file}`, root);
        assert.ok(existsSync(url), file);
        assert.ok(statSync(url).size < 400_000, `${file} is small enough to ship`);
      }
      assert.ok(tr.messages.stickers[id] && en.messages.stickers[id], id);
    }
    assert.equal(new Set(STICKERS.map((s) => s.emoji)).size, STICKERS.length);
  });
  it('are exactly the reactions the database accepts', () => {
    const sql = readFileSync(new URL('supabase/migrations/20270121000000_message_notifications.sql', root), 'utf8');
    const list = /_reaction_allowed[\s\S]*?array\[([^\]]+)\]/.exec(sql)![1]!.split(',').map((e) => e.trim().slice(1, -1));
    assert.deepEqual(list, [...REACTION_EMOJIS]);
  });
  it('are read from a message only when this version knows them', () => {
    const raw = { id: 'm', type: 'text', content: '😂', metadata: { sticker: 'laugh' } };
    assert.equal(mapMessage(raw).sticker, 'laugh');
    assert.equal(mapMessage({ ...raw, metadata: { sticker: 'from-the-future' } }).sticker, null);
    assert.equal(mapMessage({ ...raw, metadata: { sticker: 7 } }).sticker, null);
    assert.equal(mapMessage({ ...raw, metadata: null }).sticker, null);
    assert.equal(mapMessage({ ...raw, type: 'image' }).sticker, null);
    // a deleted message comes back without its metadata
    assert.equal(mapMessage({ ...raw, content: null, metadata: {} }).sticker, null);
  });
  it('are found by id and by emoji', () => {
    assert.equal(stickerById('dance'), 'dance');
    assert.equal(stickerById('toString'), null);
    assert.equal(stickerForEmoji('🔥'), 'fire');
    assert.equal(stickerForEmoji('🦄'), null);
  });
});

describe('the badge of the Messages tab', () => {
  it('counts conversations, not messages, and leaves the muted and archived ones out', () => {
    const c = (unreadCount: number, isMuted = false, archivedAt: string | null = null) => ({ unreadCount, isMuted, archivedAt });
    assert.equal(unreadConversations([c(12), c(1), c(0), c(3, true), c(2, false, '2026-01-01')]), 2);
    assert.equal(unreadConversations([]), 0);
  });
});
