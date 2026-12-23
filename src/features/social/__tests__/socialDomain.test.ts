import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nextCursor, nextOffset, patchPostInPages, prependPost, removePostFromPages, withLike } from '../domain/cache.ts';
import { classifyTap } from '../../../shared/utils/doubleTap.ts';
import { mapComment, mapComments, mapDeletedFiles, mapLike, mapPost, mapPosts, mapTrending } from '../domain/mappers.ts';
import { extractMentions, extractTags, normalizeTag, parseRichText } from '../domain/text.ts';
import { acceptPicked, canAddMedia, extensionFor, mediaKind, validateComment, validateDraft, validateMedia } from '../domain/validation.ts';
import type { Post } from '../types/index.ts';

// The same vectors `supabase/verification/local_social_posts.py` feeds to `_post_tags` / `_post_mentions`.
const TAG_CASES: Array<[string, string[]]> = [
  ['Hello #World and #world again', ['world']],
  ['#İstanbul #ISTANBUL #istanbul', ['istanbul']],
  ['Çay #ÇAY #çay #şehir #ığdır', ['çay', 'şehir', 'ığdır']],
  ['no tags here, a#b, http://x.y/#section, ##double', []],
  ['#1 #12345 #_ #__ #a1', ['a1']],
  ['#x #yy', ['yy']],
  [`#${'a'.repeat(31)}`, []],
  [`#${'a'.repeat(30)}`, ['a'.repeat(30)]],
  ['(#paren) "#quote" #end.', ['paren', 'quote', 'end']],
  ['#one #two #three #four #five #six #seven #eight #nine #ten #eleven #twelve', ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']],
];

describe('tags and mentions (same rules as the database)', () => {
  for (const [text, want] of TAG_CASES) {
    it(`tags of ${JSON.stringify(text.slice(0, 40))}`, () => assert.deepEqual(extractTags(text), want));
  }
  it('mentions: 3 to 20 characters, not inside an e-mail, lower-case, once', () => {
    assert.deepEqual(extractMentions('hi @user_ax and @USER_BX, mail a@b.com, @ab @user_ax @c1d2e3'), ['user_ax', 'user_bx', 'c1d2e3']);
  });
  it('mentions are limited to five', () => {
    assert.equal(extractMentions('@aaa @bbb @ccc @ddd @eee @fff').length, 5);
  });
  it('normalizeTag accepts a typed tag and refuses what the database would refuse', () => {
    assert.equal(normalizeTag('#İstanbul'), 'istanbul');
    assert.equal(normalizeTag('a'), null);
    assert.equal(normalizeTag('123'), null);
    assert.equal(normalizeTag('x'.repeat(31)), null);
    assert.equal(normalizeTag('a b'), null);
  });
  it('the test vectors stay in the verification script', async () => {
    const { readFileSync } = await import('node:fs');
    const py = readFileSync(new URL('../../../../supabase/verification/local_social_posts.py', import.meta.url), 'utf8');
    for (const probe of ['("#İstanbul #ISTANBUL #istanbul", ["istanbul"])', '("#1 #12345 #_ #__ #a1", ["a1"])', '"#" + "a" * 31, []']) {
      assert.ok(py.includes(probe), probe);
    }
  });
});

describe('parseRichText', () => {
  it('splits a text and joins back to the original', () => {
    const text = 'Merhaba @ali_01, bugün #İstanbul ve #ankara 12 #34 mail a@b.com';
    const segments = parseRichText(text);
    assert.equal(segments.map((s) => s.text).join(''), text);
    assert.deepEqual(
      segments.filter((s) => s.kind !== 'text').map((s) => (s.kind === 'tag' ? `#${s.tag}` : s.kind === 'mention' ? `@${s.username}` : '')),
      ['@ali_01', '#istanbul', '#ankara'],
    );
  });
  it('keeps a plain text as one segment and handles an empty one', () => {
    assert.deepEqual(parseRichText('hello'), [{ kind: 'text', text: 'hello' }]);
    assert.deepEqual(parseRichText(''), []);
  });
  it('a tag right at the start or after a newline is found', () => {
    assert.deepEqual(parseRichText('#abc\n#def').filter((s) => s.kind === 'tag').length, 2);
  });
});

describe('validation', () => {
  it('knows media kinds, sizes and types', () => {
    assert.equal(mediaKind('image/PNG'), 'image');
    assert.equal(mediaKind('video/quicktime'), 'video');
    assert.equal(mediaKind('application/pdf'), null);
    assert.equal(validateMedia({ mime: 'image/jpeg', size: 0 }), 'empty_file');
    assert.equal(validateMedia({ mime: 'image/jpeg', size: 11 * 1024 * 1024 }), 'file_too_large');
    assert.equal(validateMedia({ mime: 'video/mp4', size: 49 * 1024 * 1024 }), null);
    assert.equal(validateMedia({ mime: 'image/gif', size: 10 }), 'unsupported_type');
  });
  it('up to four photos, or one video alone', () => {
    const photo = { mime: 'image/jpeg' };
    const video = { mime: 'video/mp4' };
    assert.equal(canAddMedia([], video), 'ok');
    assert.equal(canAddMedia([photo, photo, photo], photo), 'ok');
    assert.equal(canAddMedia([photo, photo, photo, photo], photo), 'too_many_files');
    assert.equal(canAddMedia([photo], video), 'mixed_media');
    assert.equal(canAddMedia([video], photo), 'mixed_media');
    assert.equal(canAddMedia([video], video), 'too_many_files');
  });
  it('a post needs text or media; community posts need a community', () => {
    const base = { body: 'hi', visibility: 'public' as const, communityId: null, media: [] };
    assert.equal(validateDraft(base), null);
    assert.equal(validateDraft({ ...base, body: '   ' }), 'empty_post');
    assert.equal(validateDraft({ ...base, body: '', media: [{ mime: 'image/png' }] }), null);
    assert.equal(validateDraft({ ...base, body: 'x'.repeat(2001) }), 'too_long');
    assert.equal(validateDraft({ ...base, visibility: 'community' }), 'community_required');
    assert.equal(validateDraft({ ...base, visibility: 'community', communityId: 'c1' }), null);
    assert.equal(validateDraft({ ...base, media: [{ mime: 'video/mp4' }, { mime: 'image/png' }] }), 'mixed_media');
  });
  it('a comment is 1 to 1000 characters', () => {
    assert.equal(validateComment('  '), 'empty');
    assert.equal(validateComment('a'), null);
    assert.equal(validateComment('a'.repeat(1001)), 'too_long');
  });
  it('picks a storage extension', () => {
    assert.equal(extensionFor('IMG_1.HEIC', 'image/jpeg'), 'jpg');
    assert.equal(extensionFor('clip.webm', 'video/webm'), 'webm');
    assert.equal(extensionFor('noext', 'x/y'), 'bin');
  });
});

describe('mappers', () => {
  const person = { id: 'u1', username: 'ali', display_name: 'Ali', avatar_url: null };
  const post = {
    id: 'p1',
    author: person,
    body: 'hi',
    visibility: 'community',
    community: { id: 'c1', name: 'Club', slug: 'club' },
    media: [{ kind: 'video', bucket: 'post-videos', path: 'p1/u1/a.mp4', mime: 'video/mp4', width: 10, height: 20, duration_ms: 3000 }, { nope: true }],
    like_count: 3,
    comment_count: 2,
    liked_by_me: true,
    created_at: '2026-12-20T10:00:00Z',
    edited_at: null,
    mine: false,
  };
  it('maps a post and drops unusable media', () => {
    const p = mapPost(post);
    assert.ok(p);
    assert.equal(p.author.displayName, 'Ali');
    assert.equal(p.community?.name, 'Club');
    assert.equal(p.media.length, 1);
    assert.equal(p.media[0]?.durationMs, 3000);
    assert.equal(p.likedByMe, true);
  });
  it('reads the staff flag only when the database says true (absent = false)', () => {
    assert.equal(mapPost(post)?.canModerate, false);
    assert.equal(mapPost({ ...post, can_moderate: true })?.canModerate, true);
    assert.equal(mapPost({ ...post, can_moderate: 'yes' })?.canModerate, false);
    const c = { id: 'c1', post_id: 'p1', parent_id: null, author: person, reply_to: null, body: 'x', deleted: false, like_count: 0, reply_count: 0, liked_by_me: false, created_at: 't', edited_at: null, mine: false };
    assert.equal(mapComment(c)?.canModerate, false);
    assert.equal(mapComment({ ...c, can_moderate: true })?.canModerate, true);
  });
  it('is tolerant: junk becomes nothing, an unknown visibility becomes friends', () => {
    assert.equal(mapPost(null), null);
    assert.equal(mapPost({ id: 'x' }), null);
    assert.deepEqual(mapPosts('nope'), []);
    assert.equal(mapPost({ ...post, visibility: 'weird' })?.visibility, 'friends');
    assert.equal(mapPosts([post, null, 5]).length, 1);
  });
  it('maps comments with replies, a deleted author and tombstones', () => {
    const c = mapComment({ id: 'c1', post_id: 'p1', parent_id: 'c0', author: null, reply_to: person, body: '', deleted: true, like_count: 2, reply_count: 0, liked_by_me: false, created_at: 't', edited_at: null, mine: false });
    assert.ok(c);
    assert.equal(c.author, null);
    assert.equal(c.replyTo?.username, 'ali');
    assert.equal(c.deleted, true);
    assert.equal(c.parentId, 'c0');
    assert.deepEqual(mapComments([{}, 3]), []);
  });
  it('maps trending tags, like state and deleted files', () => {
    assert.deepEqual(mapTrending([{ tag: 'a1', post_count: 3, author_count: 2 }, { post_count: 1 }]), [{ tag: 'a1', postCount: 3, authorCount: 2 }]);
    assert.deepEqual(mapLike({ liked: true, like_count: 4 }), { liked: true, likeCount: 4 });
    assert.deepEqual(mapLike(null), { liked: false, likeCount: 0 });
    assert.deepEqual(mapDeletedFiles({ ok: true, files: [{ bucket: 'post-images', path: 'a/b/c.jpg' }, { bucket: 1 }] }), [{ bucket: 'post-images', path: 'a/b/c.jpg' }]);
  });
});


function fakePost(id: string, over: Partial<Post> = {}): Post {
  return {
    id, author: { id: 'u', username: 'u', displayName: null, avatarUrl: null }, body: id, visibility: 'public', community: null, media: [],
    likeCount: 1, commentCount: 0, likedByMe: false, createdAt: `2026-12-20T10:0${id.length}:00Z`, editedAt: null, mine: false, ...over,
  };
}

describe('list cache helpers', () => {
  const data = { pages: [[fakePost('a'), fakePost('b')], [fakePost('c')]], pageParams: [undefined, 1] };
  it('patches one post wherever it is, without touching the others', () => {
    const next = patchPostInPages(data, 'c', (p) => withLike(p, true));
    assert.equal(next?.pages[1]?.[0]?.likeCount, 2);
    assert.equal(next?.pages[1]?.[0]?.likedByMe, true);
    assert.equal(next?.pages[0]?.[0], data.pages[0]?.[0]);
  });
  it('removes a post', () => {
    assert.deepEqual(removePostFromPages(data, 'b')?.pages.map((p) => p.map((x) => x.id)), [['a'], ['c']]);
  });
  it('prepends a new post once', () => {
    const once = prependPost(data, fakePost('n'));
    assert.equal(once?.pages[0]?.[0]?.id, 'n');
    assert.equal(prependPost(once, fakePost('n'))?.pages[0]?.length, 3);
    assert.equal(prependPost(undefined, fakePost('n')), undefined);
  });
  it('likes never go below zero and never count twice', () => {
    assert.equal(withLike(fakePost('a', { likeCount: 0, likedByMe: true }), false).likeCount, 0);
    assert.equal(withLike(fakePost('a', { likedByMe: true }), true).likeCount, 1);
  });
  it('knows when there is a next page', () => {
    const full = [fakePost('a'), fakePost('b')];
    assert.deepEqual(nextCursor(full, 2), { createdAt: full[1]?.createdAt, id: 'b' });
    assert.equal(nextCursor(full, 3), undefined);
    assert.equal(nextOffset([[1, 2], [3, 4]], 2), 4);
    assert.equal(nextOffset([[1, 2], [3]], 2), undefined);
  });
});


describe('double tap', () => {
  it('two quick taps are a double tap, a third starts over', () => {
    const a = classifyTap(0, 1000);
    assert.deepEqual(a, { kind: 'first', lastAt: 1000 });
    const b = classifyTap(a.lastAt, 1200);
    assert.deepEqual(b, { kind: 'double', lastAt: 0 });
    assert.equal(classifyTap(b.lastAt, 1300).kind, 'first');
  });
  it('slow taps are two single taps', () => {
    assert.equal(classifyTap(1000, 1400).kind, 'first');
  });
});

describe('acceptPicked', () => {
  const f = (mime: string, size = 100) => ({ uri: 'file:///x', name: 'x', mime, size });
  it('adds good files, drops bad ones and reports the first reason', () => {
    const r = acceptPicked([], [f('image/jpeg'), f('image/gif'), f('image/png', 11 * 1024 * 1024), f('image/webp')]);
    assert.equal(r.files.length, 2);
    assert.equal(r.problem, 'unsupported_type');
  });
  it('stops at four photos and refuses a video next to photos', () => {
    const four = acceptPicked([], [f('image/jpeg'), f('image/jpeg'), f('image/jpeg'), f('image/jpeg'), f('image/jpeg')]);
    assert.equal(four.files.length, 4);
    assert.equal(four.problem, 'too_many_files');
    assert.equal(acceptPicked(four.files.slice(0, 1), [f('video/mp4')]).problem, 'mixed_media');
    assert.equal(acceptPicked([], [f('video/mp4')]).problem, null);
  });
});
