import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { darkColors, lightColors } from '../../../core/theme/colors.ts';
import { chatPalette } from '../../../core/theme/chatGround.ts';
import { contrast } from '../../../core/theme/gameLook.ts';
import { GLYPHS } from '../../../shared/components/glyphs.ts';
import { CHAT_GROUNDS, CHAT_PATTERNS, DEFAULT_LOOK, lookValue, parseLook } from '../domain/chatLook.ts';
import { mapConversationDetail, mapOverview } from '../domain/mappers.ts';
import { linksOf } from '../domain/shared.ts';
import { DOTS, parsePath, PATTERN_GLYPHS, placePath, PLACES, TILE, wallPath } from '../domain/wallpaper.ts';
import type { ChatMessage } from '../types/index.ts';

const mix = (a: string, b: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

describe('the look of a chat', () => {
  it('every look survives the way to the server and back, in the shape the server checks', () => {
    for (const ground of CHAT_GROUNDS) for (const pattern of CHAT_PATTERNS) {
      const value = lookValue({ ground, pattern });
      if (value !== null) assert.match(value, /^[a-z]{1,16}\.[a-z]{1,16}$/);
      assert.deepEqual(parseLook(value), { ground, pattern });
    }
    assert.equal(lookValue(DEFAULT_LOOK), null);
  });
  it('a name this version does not know falls back on its own', () => {
    assert.deepEqual(parseLook('neon.games'), { ground: 'violet', pattern: 'games' });
    assert.deepEqual(parseLook('ocean.dragons'), { ground: 'ocean', pattern: 'none' });
    for (const bad of [null, undefined, '', '.', 'x']) assert.deepEqual(parseLook(bad), DEFAULT_LOOK);
  });
  it('text is readable on every ground, also where a drawing lies under it', () => {
    for (const c of [darkColors, lightColors]) {
      for (const id of CHAT_GROUNDS) for (const stop of c.chatGrounds[id]) for (const k of ['text', 'textSecondary', 'textMuted', 'primaryInk'] as const) {
        const line = mix(stop, c.text, 0.06);
        assert.ok(contrast(c[k], stop) >= 4.5, `${k} on ${id} ${stop}: ${contrast(c[k], stop).toFixed(2)}`);
        // Where one of its thin lines crosses a letter.
        assert.ok(contrast(c[k], line) >= 4.3, `${k} on a line on ${id}: ${contrast(c[k], line).toFixed(2)}`);
      }
      assert.deepEqual(c.chatGrounds.violet, c.backdrop, 'the default is the ground of every other screen');
    }
  });
});

describe('the colours of a chat with a ground of its own', () => {
  it('everything written on its bubbles, buttons and message box is readable', () => {
    for (const [base, isDark] of [[darkColors, true], [lightColors, false]] as const) for (const id of CHAT_GROUNDS) {
      const c = chatPalette(base, id, isDark);
      for (const g of ['background', 'surface', 'surfaceSecondary'] as const) for (const k of ['text', 'textSecondary', 'primaryInk', 'danger', 'success'] as const) assert.ok(contrast(c[k], c[g]) >= 4.5, `${isDark ? 'dark' : 'light'} ${id}: ${k} on ${g} ${contrast(c[k], c[g]).toFixed(2)}`);
      assert.notEqual(c.surface, c.surfaceSecondary);
    }
    assert.equal(chatPalette(darkColors, 'violet', true), darkColors);
  });
});

describe('the wall of a chat', () => {
  it('reads path data the way SVG does: repeated arguments, numbers run together, arc flags', () => {
    assert.deepEqual(parsePath('M1 2 3 4').map((c) => c.op), ['M', 'L']);
    assert.deepEqual(parsePath('m1-2.5.5'.replace('.5.5', '.5')).map((c) => c.n), [[1, -2.5]]);
    assert.deepEqual(parsePath('M0 0a1.5 1.5 0 010-.01z')[1], { op: 'a', n: [1.5, 1.5, 0, 0, 1, 0, -0.01] });
    assert.throws(() => parsePath('M1 x'));
  });
  it('places, scales and turns a path', () => {
    assert.equal(placePath('M1 2h3v4z', { x: 10, y: 20, scale: 2, angle: 0 }), 'M12 24L18 24L18 32Z');
    assert.equal(placePath('M1 0l1 0', { x: 0, y: 0, scale: 1, angle: 90 }), 'M0 1l0 1');
    // After a close the pen is back at the start.
    assert.equal(placePath('M2 2h4zh1', { x: 0, y: 0, scale: 1, angle: 0 }), 'M2 2L6 2ZL3 2');
    // A small m at the start is a place.
    assert.equal(placePath('m1 1 2 0', { x: 5, y: 5, scale: 1, angle: 0 }), 'M6 6l2 0');
  });
  it('every pattern has its icons, and each can be read', () => {
    for (const [id, names] of Object.entries(PATTERN_GLYPHS)) {
      assert.equal(names.length, PLACES.length, id);
      for (const n of names) assert.ok(parsePath((GLYPHS as Record<string, string>)[n]!).length > 0, `${id}: ${n}`);
    }
  });
  it('no two drawings touch, also across the seam of the tile and of the shifted rows', () => {
    const at = (x: number, y: number) => [-1, 0, 1].flatMap((r) => [-1, 0, 1].map((c) => ({ x: x + c * TILE.width + (r === 0 ? 0 : TILE.width / 2), y: y + r * TILE.height })));
    // The drawing of an icon stays inside a circle of 0.46 of its box.
    const all = [...PLACES.map((p) => ({ ...p, r: p.size * 0.46 })), ...DOTS];
    all.forEach((a, i) => all.forEach((b, j) => {
      for (const q of at(b.x, b.y)) if (i !== j || q.x !== a.x || q.y !== a.y) assert.ok(Math.hypot(q.x - a.x, q.y - a.y) >= a.r + b.r + 2, `${i} and ${j}: ${Math.hypot(q.x - a.x, q.y - a.y).toFixed(1)} < ${(a.r + b.r + 2).toFixed(1)}`);
    }));
  });
  it('covers the window without a stray number, and stays small enough to draw', () => {
    for (const [w, h] of [[375, 667], [430, 932], [1024, 1366]] as const) {
      const d = wallPath('mix', GLYPHS, w, h);
      assert.doesNotMatch(d, /NaN|undefined|Infinity|e-/);
      parsePath(d);
      assert.ok(d.length < (w * h) / 4, `${w}x${h}: ${d.length}`);
    }
    assert.equal(wallPath('none', GLYPHS, 400, 800), '');
    assert.equal(wallPath('mix', GLYPHS, 0, 800), '');
  });
});

const message = (over: Partial<ChatMessage>): ChatMessage => ({
  id: 'm', clientId: 'c', seq: 1, conversationId: 'v', sender: { id: 'u', username: 'melike', displayName: 'Melike', avatarUrl: null } as ChatMessage['sender'], type: 'text', content: null, replyTo: null, attachments: [], reactions: [],
  createdAt: '2026-12-01T10:00:00Z', editedAt: null, deletedAt: null, pinnedAt: null, system: null, gameInvite: null, sticker: null, status: 'read', ...over,
});

describe('what was shared', () => {
  it('lists each address with its site and what was written around it', () => {
    const [a, b] = linksOf([message({ content: 'şuna bak https://www.youtube.com/watch?v=1. ve http://example.org:80/a' })]);
    assert.deepEqual([a!.host, a!.url, a!.sender], ['youtube.com', 'https://www.youtube.com/watch?v=1', 'Melike']);
    assert.equal(a!.note, 'şuna bak . ve');
    assert.equal(b!.host, 'example.org');
    assert.notEqual(a!.key, b!.key);
    assert.equal(linksOf([message({ content: 'https://example.org' })])[0]!.note, null);
  });
  it('leaves out deleted messages, and shows the real site behind a disguised address', () => {
    assert.deepEqual(linksOf([message({ content: 'https://example.org', deletedAt: '2026-12-02T10:00:00Z' }), message({ content: 'merhaba' })]), []);
    assert.equal(linksOf([message({ content: 'https://bank.com@evil.example/x' })])[0]!.host, 'evil.example');
  });
});

describe('reading the answers of the server', () => {
  it('the detail of a chat carries my look and whether I archived it', () => {
    const d = mapConversationDetail({ id: 'v', type: 'direct', state: { look: 'ocean.space', archived_at: '2026-12-01T10:00:00Z' }, members: [] });
    assert.deepEqual([d.look, d.isArchived], ['ocean.space', true]);
    assert.deepEqual([mapConversationDetail({ id: 'v', state: null }).look, mapConversationDetail({ id: 'v', state: {} }).isArchived], [null, false]);
  });
  it('games are there for two people only', () => {
    assert.deepEqual(mapOverview({ messages: 5, media: 2, files: 1, first_at: 'x', friends_since: 'y', games: 3, ahead_me: 2, ahead_other: 1 }), { messages: 5, media: 2, files: 1, firstAt: 'x', friendsSince: 'y', games: { count: 3, aheadMe: 2, aheadOther: 1 } });
    assert.deepEqual(mapOverview({ messages: 5 }), { messages: 5, media: 0, files: 0, firstAt: null, friendsSince: null, games: null });
  });
});
