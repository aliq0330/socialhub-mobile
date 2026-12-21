import type { ServiceResult } from '../../../shared/utils/result.ts';
import type {
  CommentSort,
  CommunityRef,
  FeedScope,
  LikeState,
  PickedMedia,
  Post,
  PostComment,
  PostCursor,
  PostVisibility,
  TrendingTag, TagStats } from '../types/index.ts';

export type Source = 'supabase' | 'unavailable';

export const PAGE_SIZE = 20;
export const COMMENT_PAGE_SIZE = 20;
export const REPLY_PAGE_SIZE = 20;

export interface PublishInput {
  id: string;
  body: string;
  visibility: PostVisibility;
  communityId: string | null;
  files: PickedMedia[];
  /** A venue type id the author tagged the post with. */
  venueId?: string | null;
  onProgress?: (fraction: number) => void;
}

/**
 * Posts, comments, likes and trending tags over the database functions of migration 20261223000000. Who may see or do what is
 * decided by the database; this port only carries the calls and the file uploads. There is no demo data: without a backend
 * every call answers `not_configured` and the screens say so.
 */
export interface PostsService {
  readonly source: Source;

  feed(scope: FeedScope, cursor: PostCursor | null, limit?: number): Promise<ServiceResult<Post[]>>;
  userPosts(userId: string, cursor: PostCursor | null, limit?: number): Promise<ServiceResult<Post[]>>;
  tagPosts(tag: string, cursor: PostCursor | null, limit?: number): Promise<ServiceResult<Post[]>>;
  communityPosts(communityId: string, cursor: PostCursor | null, limit?: number): Promise<ServiceResult<Post[]>>;
  get(id: string): Promise<ServiceResult<Post>>;
  trending(limit?: number): Promise<ServiceResult<TrendingTag[]>>;
  tagStats(tag: string): Promise<ServiceResult<TagStats>>;
  /** Follow or stop following a tag: new public posts with it notify you once a day. */
  followTag(tag: string, follow: boolean): Promise<ServiceResult<true>>;
  /** Communities the caller may post in right now. */
  myCommunities(): Promise<ServiceResult<CommunityRef[]>>;

  /** Uploads the files, then creates the post (same `id` twice gives the same post). Files of a failed attempt are removed. */
  publish(input: PublishInput): Promise<ServiceResult<Post>>;
  edit(id: string, body: string): Promise<ServiceResult<Post>>;
  /** Deletes the post and removes its files from storage (best effort). */
  remove(id: string): Promise<ServiceResult<true>>;
  setLike(id: string, liked: boolean): Promise<ServiceResult<LikeState>>;

  listComments(postId: string, sort: CommentSort, offset: number, limit?: number): Promise<ServiceResult<PostComment[]>>;
  listReplies(commentId: string, offset: number, limit?: number): Promise<ServiceResult<PostComment[]>>;
  /** `file` is an optional photo, uploaded before the comment is written. */
  addComment(input: { id: string; postId: string; body: string; parentId: string | null; file?: PickedMedia | null }): Promise<ServiceResult<PostComment>>;
  editComment(id: string, body: string): Promise<ServiceResult<PostComment>>;
  removeComment(id: string): Promise<ServiceResult<true>>;
  setCommentLike(id: string, liked: boolean): Promise<ServiceResult<LikeState>>;

  /** Short-lived signed URLs of private files, keyed `bucket/path`. A file that cannot be signed has no entry. */
  signedUrls(items: ReadonlyArray<{ bucket: string; path: string }>): Promise<Record<string, string>>;
}
