import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SupabasePostsService, type PostsClient, type UploadRequest } from '../services/supabase/supabasePostsService.ts';
import { unavailablePostsService } from '../services/unavailablePostsService.ts';

const person = { id: 'u1', username: 'ali', display_name: 'Ali', avatar_url: null };
const postJson = (id: string, extra: Record<string, unknown> = {}) => ({
  id, author: person, body: 'hi', visibility: 'public', community: null, media: [], like_count: 0, comment_count: 0,
  liked_by_me: false, created_at: '2026-12-20T10:00:00Z', edited_at: null, mine: true, ...extra,
});

interface Fake {
  calls: Array<{ name: string; args: Record<string, unknown> | undefined }>;
  removed: Array<{ bucket: string; paths: string[] }>;
  uploads: UploadRequest[];
  service: SupabasePostsService;
}

function fake(opts: { rpc?: (name: string, args?: Record<string, unknown>) => { data?: unknown; error?: { message: string } }; uploadStatus?: number; session?: boolean; small?: boolean } = {}): Fake {
  const calls: Fake['calls'] = [];
  const removed: Fake['removed'] = [];
  const uploads: UploadRequest[] = [];
  let n = 0;
  const client = {
    rpc: async (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      return opts.rpc ? { data: null, error: null, ...opts.rpc(name, args) } : { data: null, error: null };
    },
    auth: { getSession: async () => ({ data: { session: opts.session === false ? null : { access_token: 'tok', user: { id: 'u1' } } } }) },
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          removed.push({ bucket, paths });
          return { data: null, error: null };
        },
        createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://signed/${bucket}/${path}` })), error: null }),
      }),
    },
  } as unknown as PostsClient;
  const service = new SupabasePostsService({
    client, supabaseUrl: 'https://x.supabase.co/', anonKey: 'anon', randomId: () => `r${++n}`,
    smallCopy: opts.small ? async () => ({ uri: 'file:///small.jpg', mimeType: 'image/jpeg' }) : undefined,
    transport: async (req) => {
      uploads.push(req);
      return { status: opts.uploadStatus ?? 200, body: '' };
    },
  });
  return { calls, removed, uploads, service };
}

const photo = { uri: 'file:///a.jpg', name: 'a.jpg', mime: 'image/jpeg', size: 1000, width: 10, height: 20 };

describe('SupabasePostsService', () => {
  it('reads a feed page with the cursor of the last post', async () => {
    const f = fake({ rpc: () => ({ data: [postJson('p1'), { broken: true }] }) });
    const r = await f.service.feed('friends', { createdAt: '2026-12-20T09:00:00Z', id: 'p0' });
    assert.ok(r.ok);
    assert.equal(r.value.length, 1);
    assert.deepEqual(f.calls[0], { name: 'feed_page', args: { p_scope: 'friends', p_before_ts: '2026-12-20T09:00:00Z', p_before_id: 'p0', p_lim: 20 } });
  });

  it('maps a database error code to a stable code', async () => {
    const f = fake({ rpc: () => ({ error: { message: 'rate_limited' } }) });
    const r = await f.service.setLike('p1', true);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.error.code, 'rate_limited');
  });

  it('publishes: uploads to <post>/<user>/<uuid>.<ext>, then calls create_post with the uploaded files', async () => {
    const f = fake({ rpc: (name) => (name === 'create_post' ? { data: postJson('p1') } : {}) });
    const r = await f.service.publish({ id: 'p1', body: ' hello #x ', visibility: 'friends', communityId: null, files: [photo, { ...photo, name: 'b.png', mime: 'image/png' }] });
    assert.ok(r.ok);
    assert.equal(f.uploads.length, 2);
    assert.equal(f.uploads[0]?.url, 'https://x.supabase.co/storage/v1/object/post-images/p1/u1/r1.jpg');
    assert.equal(f.uploads[0]?.headers.Authorization, 'Bearer tok');
    assert.equal(f.uploads[1]?.url, 'https://x.supabase.co/storage/v1/object/post-images/p1/u1/r2.png');
    const args = f.calls.find((c) => c.name === 'create_post')?.args as { p_body: string; p_media: Array<{ path: string; size: number }>; p_community_id: unknown };
    assert.equal(args.p_body, 'hello #x');
    assert.equal(args.p_community_id, null);
    assert.deepEqual(args.p_media.map((m) => m.path), ['p1/u1/r1.jpg', 'p1/u1/r2.png']);
    assert.equal(args.p_media[0]?.size, 1000);
  });

  it('a large photo is sent with its small copy, and the post keeps the name that says so', async () => {
    const f = fake({ small: true, rpc: () => ({ data: postJson('p1') }) });
    assert.ok((await f.service.publish({ id: 'p1', body: 'x', visibility: 'public', communityId: null, files: [photo] })).ok);
    assert.deepEqual(f.uploads.map((u) => [u.url.split('/').pop(), u.file.uri, u.headers['cache-control']]), [['r1.jpgs', 'file:///small.jpg', 'max-age=31536000'], ['r1.jpgl', 'file:///a.jpg', 'max-age=31536000']]);
    assert.equal((f.calls[0]?.args as { p_media: Array<{ path: string }> }).p_media[0]?.path, 'p1/u1/r1.jpgl');
    await (f.service as unknown as { removeFiles(x: unknown): Promise<void> }).removeFiles([{ bucket: 'post-images', path: 'p1/u1/r1.jpgl' }]);
    assert.deepEqual(f.removed, [{ bucket: 'post-images', paths: ['p1/u1/r1.jpgl', 'p1/u1/r1.jpgs'] }]);
  });

  it('a video goes to the video bucket', async () => {
    const f = fake({ rpc: () => ({ data: postJson('p1') }) });
    await f.service.publish({ id: 'p1', body: '', visibility: 'public', communityId: null, files: [{ uri: 'file:///v.mov', name: 'v.mov', mime: 'video/quicktime', size: 5000 }] });
    assert.match(f.uploads[0]?.url ?? '', /post-videos\/p1\/u1\/r1\.mov$/);
  });

  it('removes the uploaded files when create_post fails', async () => {
    const f = fake({ rpc: () => ({ error: { message: 'forbidden' } }) });
    const r = await f.service.publish({ id: 'p1', body: 'x', visibility: 'friends', communityId: null, files: [photo] });
    assert.equal(r.ok, false);
    assert.deepEqual(f.removed, [{ bucket: 'post-images', paths: ['p1/u1/r1.jpg'] }]);
  });

  it('removes already uploaded files when a later upload fails, and does not call create_post', async () => {
    let count = 0;
    const f = fake();
    const service = new SupabasePostsService({
      client: (f.service as unknown as { deps: { client: PostsClient } }).deps.client, supabaseUrl: 'https://x', anonKey: 'a', randomId: () => `r${++count}`,
      transport: async () => ({ status: count >= 2 ? 500 : 200, body: '' }),
    });
    const r = await service.publish({ id: 'p1', body: 'x', visibility: 'public', communityId: null, files: [photo, photo] });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.error.code, 'upload_failed');
    assert.ok(!f.calls.some((c) => c.name === 'create_post'));
    assert.equal(f.removed.length, 1);
  });

  it('refuses a bad draft before any upload', async () => {
    const f = fake();
    const empty = await f.service.publish({ id: 'p1', body: '  ', visibility: 'public', communityId: null, files: [] });
    assert.ok(!empty.ok && empty.error.code === 'empty_post');
    const community = await f.service.publish({ id: 'p1', body: 'x', visibility: 'community', communityId: null, files: [] });
    assert.ok(!community.ok && community.error.code === 'invalid_input');
    const gif = await f.service.publish({ id: 'p1', body: 'x', visibility: 'public', communityId: null, files: [{ ...photo, mime: 'image/gif' }] });
    assert.ok(!gif.ok && gif.error.code === 'unsupported_type');
    const big = await f.service.publish({ id: 'p1', body: 'x', visibility: 'public', communityId: null, files: [{ ...photo, size: 11 * 1024 * 1024 }] });
    assert.ok(!big.ok && big.error.code === 'file_too_large');
    assert.equal(f.uploads.length, 0);
    assert.equal(f.calls.length, 0);
  });

  it('needs a session to upload', async () => {
    const f = fake({ session: false });
    const r = await f.service.publish({ id: 'p1', body: 'x', visibility: 'public', communityId: null, files: [photo] });
    assert.ok(!r.ok && r.error.code === 'not_signed_in');
  });

  it('a community id is only sent for community posts', async () => {
    const f = fake({ rpc: () => ({ data: postJson('p1') }) });
    await f.service.publish({ id: 'p1', body: 'x', visibility: 'public', communityId: 'c1', files: [] });
    assert.equal((f.calls[0]?.args as { p_community_id: unknown }).p_community_id, null);
  });

  it('deleting a post removes the files the server listed', async () => {
    const f = fake({ rpc: () => ({ data: { ok: true, files: [{ bucket: 'post-images', path: 'p1/u1/a.jpg' }, { bucket: 'post-videos', path: 'p1/u1/b.mp4' }] } }) });
    const r = await f.service.remove('p1');
    assert.ok(r.ok);
    assert.deepEqual(f.removed.map((x) => x.bucket).sort(), ['post-images', 'post-videos']);
  });

  it('comments: add with a parent, like, list', async () => {
    const comment = { id: 'c1', post_id: 'p1', parent_id: 'c0', author: person, reply_to: null, body: 'yes', deleted: false, like_count: 0, reply_count: 0, liked_by_me: false, created_at: 't', edited_at: null, mine: true };
    const f = fake({ rpc: (name) => (name === 'set_comment_like' ? { data: { liked: true, like_count: 3 } } : name === 'list_comments' ? { data: [comment] } : { data: comment }) });
    const added = await f.service.addComment({ id: 'c1', postId: 'p1', body: ' yes ', parentId: 'c0' });
    assert.ok(added.ok && added.value.parentId === 'c0');
    assert.deepEqual(f.calls[0]?.args, { p_id: 'c1', p_post_id: 'p1', p_body: 'yes', p_parent_id: 'c0' });
    const liked = await f.service.setCommentLike('c1', true);
    assert.ok(liked.ok && liked.value.likeCount === 3);
    const list = await f.service.listComments('p1', 'newest', 20);
    assert.ok(list.ok && list.value.length === 1);
    assert.deepEqual(f.calls[2]?.args, { p_post_id: 'p1', p_sort: 'newest', p_offset: 20, p_lim: 20 });
  });

  it('a comment photo is uploaded into the post folder, sent with the comment, and removed again when the comment is refused', async () => {
    const comment = { id: 'c2', post_id: 'p1', parent_id: null, author: person, reply_to: null, body: '', deleted: false, like_count: 0, reply_count: 0, liked_by_me: false, created_at: 't', edited_at: null, mine: true, image: { bucket: 'post-images', path: 'p1/u1/r1.jpg', width: 10, height: 20 } };
    const ok = fake({ rpc: () => ({ data: comment }) });
    const added = await ok.service.addComment({ id: 'c2', postId: 'p1', body: '', parentId: null, file: photo });
    assert.ok(added.ok && added.value.image?.path === 'p1/u1/r1.jpg');
    assert.equal(ok.uploads[0]?.url, 'https://x.supabase.co/storage/v1/object/post-images/p1/u1/r1.jpg');
    assert.deepEqual(ok.calls[0]?.args, { p_id: 'c2', p_post_id: 'p1', p_body: '', p_parent_id: null, p_image: { path: 'p1/u1/r1.jpg', mime: 'image/jpeg', width: 10, height: 20 } });

    const refused = fake({ rpc: () => ({ error: { message: 'rate_limited' } }) });
    const r = await refused.service.addComment({ id: 'c3', postId: 'p1', body: 'x', parentId: null, file: photo });
    assert.equal(r.ok, false);
    assert.deepEqual(refused.removed, [{ bucket: 'post-images', paths: ['p1/u1/r1.jpg'] }]);
  });

  it('deleting my comment removes its photo file', async () => {
    const f = fake({ rpc: () => ({ data: { ok: true, files: [{ bucket: 'post-images', path: 'p1/u1/r1.jpg' }] } }) });
    const r = await f.service.removeComment('c2');
    assert.ok(r.ok);
    assert.deepEqual(f.removed, [{ bucket: 'post-images', paths: ['p1/u1/r1.jpg'] }]);
  });

  it('signs urls per bucket', async () => {
    const f = fake();
    const urls = await f.service.signedUrls([{ bucket: 'post-images', path: 'a' }, { bucket: 'post-videos', path: 'b' }]);
    assert.deepEqual(urls, { 'post-images/a': 'https://signed/post-images/a', 'post-videos/b': 'https://signed/post-videos/b' });
  });
});

describe('unavailablePostsService', () => {
  it('never invents posts', async () => {
    const r = await unavailablePostsService.feed('all', null);
    assert.ok(!r.ok && r.error.code === 'not_configured');
    assert.deepEqual(await unavailablePostsService.signedUrls([{ bucket: 'b', path: 'p' }]), {});
  });
});
