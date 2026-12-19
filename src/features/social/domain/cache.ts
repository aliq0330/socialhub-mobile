import type { Post, PostComment, PostCursor } from '../types/index.ts';

/** The shape react-query keeps for an infinite list; only what these helpers touch. */
export interface Pages<T> {
  pages: T[][];
}

export function mapPages<T, D extends Pages<T>>(data: D | undefined, fn: (item: T) => T | null): D | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((page) => page.flatMap((item) => { const next = fn(item); return next === null ? [] : [next]; })) };
}

/** Applies `patch` to the post with this id wherever it sits in a list of pages. */
export function patchPostInPages<D extends Pages<Post>>(data: D | undefined, id: string, patch: (p: Post) => Post): D | undefined {
  return mapPages<Post, D>(data, (p) => (p.id === id ? patch(p) : p));
}

export function removePostFromPages<D extends Pages<Post>>(data: D | undefined, id: string): D | undefined {
  return mapPages<Post, D>(data, (p) => (p.id === id ? null : p));
}

export function patchCommentInPages<D extends Pages<PostComment>>(data: D | undefined, id: string, patch: (c: PostComment) => PostComment): D | undefined {
  return mapPages<PostComment, D>(data, (c) => (c.id === id ? patch(c) : c));
}

/** The cursor for the next page, or `undefined` when the last page was short (nothing more to load). */
export function nextCursor(last: Post[] | undefined, pageSize: number): PostCursor | undefined {
  if (!last || last.length < pageSize) return undefined;
  const tail = last[last.length - 1];
  return tail ? { createdAt: tail.createdAt, id: tail.id } : undefined;
}

/** Offset of the next page of comments or replies (they are paged by position), `undefined` at the end. */
export function nextOffset(pages: ReadonlyArray<ReadonlyArray<unknown>>, pageSize: number): number | undefined {
  const last = pages[pages.length - 1];
  if (!last || last.length < pageSize) return undefined;
  return pages.reduce((n, p) => n + p.length, 0);
}

/** Adds a freshly written post at the top of the first page, once. */
export function prependPost<D extends Pages<Post>>(data: D | undefined, post: Post): D | undefined {
  if (!data) return data;
  if (data.pages.some((page) => page.some((p) => p.id === post.id))) return data;
  const [first = [], ...rest] = data.pages;
  return { ...data, pages: [[post, ...first], ...rest] };
}

/** The like change of one post: flips the flag and moves the count by one (never below zero). */
export function withLike<T extends { likedByMe: boolean; likeCount: number }>(item: T, liked: boolean): T {
  if (item.likedByMe === liked) return item;
  return { ...item, likedByMe: liked, likeCount: Math.max(0, item.likeCount + (liked ? 1 : -1)) };
}
