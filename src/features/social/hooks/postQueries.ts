import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import type { ServiceResult } from '@/shared/utils/result';

import { nextCursor, nextOffset, patchCommentInPages, patchPostInPages, prependPost, removePostFromPages, withLike } from '../domain/cache';
import { COMMENT_PAGE_SIZE, PAGE_SIZE, REPLY_PAGE_SIZE } from '../services/postsService';
import { newPostId, postsService } from '../services';
import type { CommentSort, FeedScope, Post, PostComment, PostCursor, PostMedia, PickedMedia } from '../types';

export const postKeys = {
  all: ['posts'] as const,
  feed: (u: string | null, scope: FeedScope) => ['posts', 'feed', u, scope] as const,
  user: (u: string | null, target: string) => ['posts', 'user', u, target] as const,
  tag: (u: string | null, tag: string) => ['posts', 'tag', u, tag] as const,
  community: (u: string | null, id: string) => ['posts', 'community', u, id] as const,
  post: (u: string | null, id: string) => ['posts', 'post', u, id] as const,
  comments: (u: string | null, postId: string, sort: CommentSort) => ['posts', 'comments', u, postId, sort] as const,
  replies: (u: string | null, commentId: string) => ['posts', 'replies', u, commentId] as const,
  trending: (u: string | null) => ['posts', 'trending', u] as const,
  tagStats: (u: string | null, tag: string) => ['posts', 'tagStats', u, tag] as const,
  myCommunities: (u: string | null) => ['posts', 'myCommunities', u] as const,
};

/** `live` = a real signed-in account on a configured backend. Without one there are no posts at all (never made-up ones). */
export function usePostsUser(): { user: string | null; live: boolean } {
  const user = useCurrentUserId();
  return { user, live: postsService.source === 'supabase' && !!user && user !== DEMO_USER_ID };
}

/** Throws an Error carrying the stable code (`code`) and the translated text (`message`) of a failed result. */
export function unwrap<T>(result: ServiceResult<T>): T {
  if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.value;
}

export function errorCode(e: unknown): string | null {
  return e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : null;
}

export function errorText(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

// ---------------------------------------------------------------- lists

function usePostPages(key: readonly unknown[], enabled: boolean, load: (cursor: PostCursor | null) => Promise<ServiceResult<Post[]>>) {
  return useInfiniteQuery({
    queryKey: key,
    enabled,
    initialPageParam: null as PostCursor | null,
    queryFn: async ({ pageParam }) => unwrap(await load(pageParam)),
    getNextPageParam: (last) => nextCursor(last, PAGE_SIZE) ?? null,
    select: (data) => ({ ...data, posts: data.pages.flat() }),
  });
}

export function useFeed(scope: FeedScope) {
  const { user, live } = usePostsUser();
  return usePostPages(postKeys.feed(user, scope), live, (c) => postsService.feed(scope, c));
}

export function useUserPosts(userId: string) {
  const { user, live } = usePostsUser();
  return usePostPages(postKeys.user(user, userId), live && userId !== '', (c) => postsService.userPosts(userId, c));
}

export function useTagPosts(tag: string) {
  const { user, live } = usePostsUser();
  return usePostPages(postKeys.tag(user, tag), live && tag !== '', (c) => postsService.tagPosts(tag, c));
}

/** The numbers of a tag page. Null when the database has no `tag_stats` yet: the page then shows only the posts. */
export function useTagStats(tag: string) {
  const { user, live } = usePostsUser();
  return useQuery({
    queryKey: postKeys.tagStats(user, tag),
    enabled: live && tag !== '',
    queryFn: async () => {
      const result = await postsService.tagStats(tag);
      return result.ok ? result.value : null;
    },
  });
}

export function useFollowTag(tag: string) {
  const { user } = usePostsUser();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (follow: boolean) => unwrap(await postsService.followTag(tag, follow)),
    onSettled: () => void qc.invalidateQueries({ queryKey: postKeys.tagStats(user, tag) }),
  });
}

export function useCommunityPosts(communityId: string) {
  const { user, live } = usePostsUser();
  return usePostPages(postKeys.community(user, communityId), live && communityId !== '', (c) => postsService.communityPosts(communityId, c));
}

export function usePost(id: string) {
  const { user, live } = usePostsUser();
  return useQuery({ queryKey: postKeys.post(user, id), enabled: live && id !== '', queryFn: async () => unwrap(await postsService.get(id)) });
}

export function useTrendingTags(limit = 10) {
  const { user, live } = usePostsUser();
  return useQuery({ queryKey: [...postKeys.trending(user), limit], enabled: live, staleTime: 60_000, queryFn: async () => unwrap(await postsService.trending(limit)) });
}

export function useMyPostCommunities(enabled = true) {
  const { user, live } = usePostsUser();
  return useQuery({ queryKey: postKeys.myCommunities(user), enabled: live && enabled, queryFn: async () => unwrap(await postsService.myCommunities()) });
}

export function useComments(postId: string, sort: CommentSort) {
  const { user, live } = usePostsUser();
  return useInfiniteQuery({
    queryKey: postKeys.comments(user, postId, sort),
    enabled: live && postId !== '',
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => unwrap(await postsService.listComments(postId, sort, pageParam)),
    getNextPageParam: (_last, pages) => nextOffset(pages, COMMENT_PAGE_SIZE) ?? null,
    select: (data) => ({ ...data, comments: data.pages.flat() }),
  });
}

export function useReplies(commentId: string, enabled: boolean) {
  const { user, live } = usePostsUser();
  return useInfiniteQuery({
    queryKey: postKeys.replies(user, commentId),
    enabled: live && enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => unwrap(await postsService.listReplies(commentId, pageParam)),
    getNextPageParam: (_last, pages) => nextOffset(pages, REPLY_PAGE_SIZE) ?? null,
    select: (data) => ({ ...data, replies: data.pages.flat() }),
  });
}

// ---------------------------------------------------------------- cache helpers

type PostPages = InfiniteData<Post[], PostCursor | null>;
type CommentPages = InfiniteData<PostComment[], number>;

const LIST_KINDS = ['feed', 'user', 'tag', 'community'] as const;

function patchEverywhere(qc: QueryClient, id: string, patch: (p: Post) => Post) {
  for (const kind of LIST_KINDS) {
    qc.setQueriesData<PostPages>({ queryKey: [...postKeys.all, kind] }, (data) => patchPostInPages(data, id, patch));
  }
  qc.setQueriesData<Post>({ queryKey: [...postKeys.all, 'post'] }, (data) => (data && data.id === id ? patch(data) : data));
}

function patchComments(qc: QueryClient, id: string, patch: (c: PostComment) => PostComment) {
  for (const kind of ['comments', 'replies'] as const) {
    qc.setQueriesData<CommentPages>({ queryKey: [...postKeys.all, kind] }, (data) => patchCommentInPages(data, id, patch));
  }
}

// ---------------------------------------------------------------- writes

/** Like or unlike. The heart answers at once; the server's count replaces the guess; a refusal puts everything back. */
export function useTogglePostLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, liked }: { id: string; liked: boolean }) => unwrap(await postsService.setLike(id, liked)),
    onMutate: ({ id, liked }) => {
      patchEverywhere(qc, id, (p) => withLike(p, liked));
    },
    onSuccess: (state, { id }) => {
      patchEverywhere(qc, id, (p) => ({ ...p, likedByMe: state.liked, likeCount: state.likeCount }));
    },
    onError: (_e, { id, liked }) => {
      patchEverywhere(qc, id, (p) => withLike(p, !liked));
    },
  });
}

export function useToggleCommentLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, liked }: { id: string; liked: boolean }) => unwrap(await postsService.setCommentLike(id, liked)),
    onMutate: ({ id, liked }) => patchComments(qc, id, (c) => withLike(c, liked)),
    onSuccess: (state, { id }) => patchComments(qc, id, (c) => ({ ...c, likedByMe: state.liked, likeCount: state.likeCount })),
    onError: (_e, { id, liked }) => patchComments(qc, id, (c) => withLike(c, !liked)),
  });
}

export interface PublishArgs {
  body: string;
  visibility: Post['visibility'];
  communityId: string | null;
  files: Parameters<typeof postsService.publish>[0]['files'];
  venueId?: string | null;
  onProgress?: (fraction: number) => void;
}

/** The post id is chosen once per draft, so sending the same draft twice cannot make two posts. */
export function usePublishPost() {
  const qc = useQueryClient();
  const [draftId, setDraftId] = useState(() => newPostId());
  const mutation = useMutation({
    mutationFn: async (args: PublishArgs) => unwrap(await postsService.publish({ id: draftId, ...args })),
    onSuccess: (post) => {
      setDraftId(newPostId());
      qc.setQueriesData<PostPages>({ queryKey: [...postKeys.all, 'feed'] }, (data) => prependPost(data, post));
      qc.setQueryData(postKeys.post(post.author.id, post.id), post);
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'user'] });
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'trending'] });
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'tag'] });
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'community'] });
    },
  });
  return mutation;
}

export function useEditPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => unwrap(await postsService.edit(id, body)),
    onSuccess: (post) => {
      patchEverywhere(qc, post.id, () => post);
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'trending'] });
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'tag'] });
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await postsService.remove(id)),
    onSuccess: (_v, id) => {
      for (const kind of LIST_KINDS) {
        qc.setQueriesData<PostPages>({ queryKey: [...postKeys.all, kind] }, (data) => removePostFromPages(data, id));
      }
      qc.removeQueries({ queryKey: [...postKeys.all, 'post'], predicate: (q) => q.queryKey[3] === id });
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'trending'] });
    },
  });
}

export function useAddComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body, parentId, file }: { id: string; body: string; parentId: string | null; file?: PickedMedia | null }) =>
      unwrap(await postsService.addComment({ id, postId, body, parentId, file })),
    onSuccess: (comment) => {
      patchEverywhere(qc, postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'comments'] });
      if (comment.parentId) void qc.invalidateQueries({ queryKey: [...postKeys.all, 'replies'] });
    },
  });
}

export function useEditComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => unwrap(await postsService.editComment(id, body)),
    onSuccess: (comment) => patchComments(qc, comment.id, () => comment),
  });
}

export function useDeleteComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await postsService.removeComment(id)),
    onSuccess: () => {
      patchEverywhere(qc, postId, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount - 1) }));
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'comments'] });
      void qc.invalidateQueries({ queryKey: [...postKeys.all, 'replies'] });
    },
  });
}

// ---------------------------------------------------------------- files

interface Cached {
  url: string;
  expiresAt: number;
}
const urlCache = new Map<string, Cached>();
const keyOf = (m: Pick<PostMedia, 'bucket' | 'path'>) => `${m.bucket}/${m.path}`;
const SIGNED_LIFETIME_MS = 55 * 60_000;

/** Signed URLs of a post's files, cached until shortly before they expire. A file that cannot be signed has no entry. */
export function useMediaUrls(media: ReadonlyArray<Pick<PostMedia, 'bucket' | 'path'>>): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const signature = useMemo(() => media.map(keyOf).join('|'), [media]);

  useEffect(() => {
    let live = true;
    const now = Date.now();
    const known: Record<string, string> = {};
    const missing: Array<Pick<PostMedia, 'bucket' | 'path'>> = [];
    for (const m of media) {
      const hit = urlCache.get(keyOf(m));
      if (hit && hit.expiresAt > now) known[keyOf(m)] = hit.url;
      else missing.push(m);
    }
    setUrls(known);
    if (missing.length === 0) return undefined;
    void postsService.signedUrls(missing).then((fresh) => {
      if (!live) return;
      const expiresAt = Date.now() + SIGNED_LIFETIME_MS;
      for (const [k, url] of Object.entries(fresh)) urlCache.set(k, { url, expiresAt });
      setUrls((cur) => ({ ...cur, ...fresh }));
    });
    return () => {
      live = false;
    };
    // `signature` stands for the list of files.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return urls;
}

export const mediaKey = keyOf;

/** Refresh helper for pull-to-refresh on the feed. */
export function useRefreshPosts(): () => Promise<void> {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: postKeys.all }), [qc]);
}
