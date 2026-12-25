import type { SupabaseClient } from '@supabase/supabase-js';

import { call, mapResult, type RpcClient } from '../../../../shared/utils/rpc.ts';
import { chatError } from '../../../../shared/utils/messagingErrors.ts';
import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { KEEP_HEADER, withSmallCopies } from '../../../../shared/media/photoRules.ts';
import { sendFile } from '../../../../shared/media/upload.ts';
import { mapComment, mapComments, mapCommunities, mapDeletedFiles, mapLike, mapPost, mapPosts, mapTagStats, mapTrending } from '../../domain/mappers.ts';
import { BUCKET_FOR, extensionFor, mediaKind, validateDraft, validateMedia } from '../../domain/validation.ts';
import type { PickedMedia, Post, PostComment, PostCursor, UploadedMedia } from '../../types/index.ts';
import { COMMENT_PAGE_SIZE, PAGE_SIZE, REPLY_PAGE_SIZE, type PostsService, type PublishInput } from '../postsService.ts';

export type PostsClient = RpcClient & Pick<SupabaseClient, 'auth' | 'storage' | 'from'>;

export interface UploadRequest {
  url: string;
  headers: Record<string, string>;
  file: { uri: string; mimeType: string };
  onProgress?: (fraction: number) => void;
}
export type UploadTransport = (request: UploadRequest) => Promise<{ status: number; body: string }>;

export interface PostsDeps {
  client: PostsClient;
  supabaseUrl: string;
  anonKey: string;
  transport: UploadTransport;
  randomId: () => string;
  /** Makes the small copy of a photo for the lists; null when it needs none. */
  smallCopy?: (photo: PickedMedia) => Promise<{ uri: string; mimeType: string } | null>;
}

export const SIGNED_URL_SECONDS = 60 * 60;

const cursorArgs = (cursor: PostCursor | null) => ({ p_before_ts: cursor?.createdAt ?? null, p_before_id: cursor?.id ?? null });
const failed = <T>(code: string): ServiceResult<T> => fail<T>(chatError(code).code, chatError(code).message);

/**
 * Photos and videos live in private buckets under `<post id>/<my user id>/<uuid>.<ext>`; `create_post` re-checks path, type,
 * size and that the object exists. Viewing uses short-lived signed URLs, which Storage only issues to people who may see the post.
 */
export class SupabasePostsService implements PostsService {
  readonly source = 'supabase' as const;
  private readonly deps: PostsDeps;

  constructor(deps: PostsDeps) {
    this.deps = deps;
  }

  private rpc<T>(name: string, args?: Record<string, unknown>) {
    return call<T>(this.deps.client, name, args);
  }

  feed(scope: Parameters<PostsService['feed']>[0], cursor: PostCursor | null, limit = PAGE_SIZE) {
    return mapResult(this.rpc('feed_page', { p_scope: scope, ...cursorArgs(cursor), p_lim: limit }), mapPosts);
  }
  userPosts(userId: string, cursor: PostCursor | null, limit = PAGE_SIZE) {
    return mapResult(this.rpc('user_posts', { p_user: userId, ...cursorArgs(cursor), p_lim: limit }), mapPosts);
  }
  tagPosts(tag: string, cursor: PostCursor | null, limit = PAGE_SIZE) {
    return mapResult(this.rpc('tag_posts', { p_tag: tag, ...cursorArgs(cursor), p_lim: limit }), mapPosts);
  }
  communityPosts(communityId: string, cursor: PostCursor | null, limit = PAGE_SIZE) {
    return mapResult(this.rpc('community_posts', { p_community: communityId, ...cursorArgs(cursor), p_lim: limit }), mapPosts);
  }
  get(id: string) {
    return this.requirePost(this.rpc('get_post', { p_id: id }));
  }
  trending(limit = 10) {
    return mapResult(this.rpc('trending_tags', { p_lim: limit }), mapTrending);
  }
  tagStats(tag: string) {
    return mapResult(this.rpc('tag_stats', { p_tag: tag }), mapTagStats);
  }

  async followTag(tag: string, follow: boolean): Promise<ServiceResult<true>> {
    const user = (await this.deps.client.auth.getSession()).data.session?.user.id;
    if (!user) return failed('not_signed_in');
    const table = this.deps.client.from('tag_follows');
    const { error } = follow ? await table.insert({ user_id: user, tag }) : await table.delete().eq('user_id', user).eq('tag', tag);
    // Following a tag you already follow is fine.
    return error && error.code !== '23505' ? failed('unknown') : ok(true as const);
  }
  myCommunities() {
    return mapResult(this.rpc('my_post_communities'), mapCommunities);
  }

  private async requirePost(promise: Promise<ServiceResult<unknown>>): Promise<ServiceResult<Post>> {
    const result = await promise;
    if (!result.ok) return result;
    const post = mapPost(result.value);
    return post ? ok(post) : failed('unknown');
  }

  async publish(input: PublishInput): Promise<ServiceResult<Post>> {
    const problem = validateDraft({ body: input.body, visibility: input.visibility, communityId: input.communityId, media: input.files });
    if (problem === 'empty_post' || problem === 'too_many_files') return failed(problem);
    if (problem) return failed('invalid_input');
    for (const file of input.files) {
      const bad = validateMedia(file);
      if (bad) return failed(bad === 'file_too_large' ? 'file_too_large' : bad === 'unsupported_type' ? 'unsupported_type' : 'invalid_file');
    }

    const session = (await this.deps.client.auth.getSession()).data.session;
    if (!session) return failed('not_signed_in');

    const uploaded: UploadedMedia[] = [];
    for (const [index, file] of input.files.entries()) {
      const result = await this.upload(file, input.id, session.user.id, session.access_token, (fraction) =>
        input.onProgress?.((index + fraction) / Math.max(1, input.files.length)),
      );
      if (!result.ok) {
        await this.removeFiles(uploaded);
        return result;
      }
      uploaded.push(result.value);
    }

    const created = await this.requirePost(
      this.rpc('create_post', {
        p_id: input.id,
        p_body: input.body.trim(),
        p_visibility: input.visibility,
        p_community_id: input.visibility === 'community' ? input.communityId : null,
        p_media: uploaded.map((u) => ({ bucket: u.bucket, path: u.path, mime: u.mime, size: u.size, width: u.width ?? null, height: u.height ?? null, duration_ms: u.durationMs ?? null })),
      }),
    );
    if (!created.ok) {
      await this.removeFiles(uploaded);
      return created;
    }
    if (!input.venueId) return created;
    // The venue tag is an extra on top of a post that already exists: if it cannot be saved, the post still stands.
    const tagged = await this.requirePost(this.rpc('set_post_venue', { p_id: created.value.id, p_venue: input.venueId }));
    return tagged.ok ? tagged : created;
  }

  private async upload(file: PickedMedia, postId: string, userId: string, token: string, onProgress: (fraction: number) => void): Promise<ServiceResult<UploadedMedia>> {
    const kind = mediaKind(file.mime);
    if (!kind) return failed('unsupported_type');
    const bucket = BUCKET_FOR[kind];
    const base = this.deps.supabaseUrl.replace(/\/+$/, '');
    let path: string;
    try {
      const { path: sent, answer: response } = await sendFile({
        name: `${postId}/${userId}/${this.deps.randomId()}`,
        extension: extensionFor(file.name, file.mime),
        file: { uri: file.uri, mimeType: file.mime },
        small: kind === 'image' ? ((await this.deps.smallCopy?.(file)) ?? null) : null,
        send: (to, what, isFile) =>
          this.deps.transport({
            url: `${base}/storage/v1/object/${bucket}/${to}`,
            headers: { apikey: this.deps.anonKey, Authorization: `Bearer ${token}`, 'x-upsert': 'false', ...KEEP_HEADER },
            file: what,
            onProgress: isFile ? onProgress : undefined,
          }),
        drop: (lost) => this.deps.client.storage.from(bucket).remove([lost]),
      });
      path = sent;
      if (response.status === 0) return failed('upload_failed');
      if (response.status === 401 || response.status === 403) return failed('forbidden');
      if (response.status === 413) return failed('file_too_large');
      if (response.status < 200 || response.status >= 300) return failed('upload_failed');
    } catch {
      return failed('upload_failed');
    }
    return ok({ bucket, path, mime: file.mime, size: file.size, width: file.width, height: file.height, durationMs: file.durationMs });
  }

  /** Best effort: a file that cannot be removed stays as an orphan, which nobody can see (the bucket policies tie reads to a visible post). */
  private async removeFiles(files: ReadonlyArray<{ bucket: string; path: string }>): Promise<void> {
    const byBucket = new Map<string, string[]>();
    for (const f of withSmallCopies(files)) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
    for (const [bucket, paths] of byBucket) {
      try {
        await this.deps.client.storage.from(bucket).remove(paths);
      } catch {
        // see above
      }
    }
  }

  edit(id: string, body: string) {
    return this.requirePost(this.rpc('edit_post', { p_id: id, p_body: body.trim() }));
  }

  async remove(id: string): Promise<ServiceResult<true>> {
    const result = await this.rpc<unknown>('delete_post', { p_id: id });
    if (!result.ok) return result;
    await this.removeFiles(mapDeletedFiles(result.value));
    return ok(true as const);
  }

  setLike(id: string, liked: boolean) {
    return mapResult(this.rpc('set_post_like', { p_id: id, p_liked: liked }), mapLike);
  }

  listComments(postId: string, sort: Parameters<PostsService['listComments']>[1], offset: number, limit = COMMENT_PAGE_SIZE) {
    return mapResult(this.rpc('list_comments', { p_post_id: postId, p_sort: sort, p_offset: offset, p_lim: limit }), mapComments);
  }
  listReplies(commentId: string, offset: number, limit = REPLY_PAGE_SIZE) {
    return mapResult(this.rpc('list_replies', { p_comment_id: commentId, p_offset: offset, p_lim: limit }), mapComments);
  }
  private async requireComment(promise: Promise<ServiceResult<unknown>>) {
    const result = await promise;
    if (!result.ok) return result;
    const comment = mapComment(result.value);
    return comment ? ok(comment) : failed<NonNullable<typeof comment>>('unknown');
  }
  async addComment(input: { id: string; postId: string; body: string; parentId: string | null; file?: PickedMedia | null }): Promise<ServiceResult<PostComment>> {
    const args = { p_id: input.id, p_post_id: input.postId, p_body: input.body.trim(), p_parent_id: input.parentId };
    const file = input.file;
    // Without a photo the call is the one every database version understands.
    if (!file) return this.requireComment(this.rpc('add_comment', args));
    const bad = validateMedia(file);
    if (bad || mediaKind(file.mime) !== 'image') return failed(bad === 'file_too_large' ? 'file_too_large' : 'unsupported_type');
    const session = (await this.deps.client.auth.getSession()).data.session;
    if (!session) return failed('not_signed_in');
    const uploaded = await this.upload(file, input.postId, session.user.id, session.access_token, () => undefined);
    if (!uploaded.ok) return uploaded;
    const image = { path: uploaded.value.path, mime: uploaded.value.mime, width: uploaded.value.width ?? null, height: uploaded.value.height ?? null };
    const created = await this.requireComment(this.rpc('add_comment', { ...args, p_image: image }));
    if (!created.ok) await this.removeFiles([uploaded.value]);
    return created;
  }
  editComment(id: string, body: string) {
    return this.requireComment(this.rpc('edit_comment', { p_id: id, p_body: body.trim() }));
  }
  async removeComment(id: string): Promise<ServiceResult<true>> {
    const result = await this.rpc<unknown>('delete_comment', { p_id: id });
    if (!result.ok) return result;
    await this.removeFiles(mapDeletedFiles(result.value));
    return ok(true as const);
  }
  setCommentLike(id: string, liked: boolean) {
    return mapResult(this.rpc('set_comment_like', { p_id: id, p_liked: liked }), mapLike);
  }

  async signedUrls(items: ReadonlyArray<{ bucket: string; path: string }>): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const byBucket = new Map<string, string[]>();
    for (const item of items) byBucket.set(item.bucket, [...(byBucket.get(item.bucket) ?? []), item.path]);
    for (const [bucket, paths] of byBucket) {
      try {
        const { data } = await this.deps.client.storage.from(bucket).createSignedUrls(paths, SIGNED_URL_SECONDS);
        for (const row of data ?? []) if (row.path && row.signedUrl) out[`${bucket}/${row.path}`] = row.signedUrl;
      } catch {
        // A file that cannot be signed simply shows no preview.
      }
    }
    return out;
  }
}
