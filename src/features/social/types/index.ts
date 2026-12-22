export type PostVisibility = 'public' | 'friends' | 'community';
export type FeedScope = 'all' | 'friends' | 'public' | 'communities';
export type CommentSort = 'popular' | 'newest' | 'oldest';
export type MediaKind = 'image' | 'video';

export interface PersonRef {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface CommunityRef {
  id: string;
  name: string;
  slug: string | null;
}

export interface PostMedia {
  kind: MediaKind;
  bucket: string;
  path: string;
  mime: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

export interface Post {
  id: string;
  author: PersonRef;
  body: string;
  visibility: PostVisibility;
  community: CommunityRef | null;
  /** The venue the author tagged the post with (a venue type id), if any. */
  venueId: string | null;
  media: PostMedia[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  /** ISO 8601 timestamps. */
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
  /** Community staff of a higher rank than the author may remove it (decided by the database, `can_moderate`). */
  canModerate: boolean;
}

export interface CommentImage {
  bucket: string;
  path: string;
  width: number | null;
  height: number | null;
}

export interface PostComment {
  id: string;
  postId: string;
  /** `null` for a top-level comment. */
  parentId: string | null;
  /** `null` when the account behind it was deleted. */
  author: PersonRef | null;
  /** Who a reply answers (shown as "@name"). */
  replyTo: PersonRef | null;
  body: string;
  /** A photo attached to the comment (a private file, shown from a signed URL). */
  image: CommentImage | null;
  /** Emptied by its author or a moderator; kept only because replies hang under it. */
  deleted: boolean;
  likeCount: number;
  replyCount: number;
  likedByMe: boolean;
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
  /** Community staff of a higher rank than the author may remove it (decided by the database, `can_moderate`). */
  canModerate: boolean;
}

/** What a tag page shows above its posts, counted over what the person may see. */
export interface TagStats {
  posts: number;
  people: number;
  today: number;
  following: boolean;
}

export interface TrendingTag {
  tag: string;
  postCount: number;
  authorCount: number;
}

export interface LikeState {
  liked: boolean;
  likeCount: number;
}

/** A page cursor: the last post of the previous page. */
export interface PostCursor {
  createdAt: string;
  id: string;
}

/** A file chosen for a post, local until it is uploaded. */
export interface PickedMedia {
  uri: string;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

export interface UploadedMedia {
  bucket: string;
  path: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

export interface NewPostInput {
  id: string;
  body: string;
  visibility: PostVisibility;
  communityId: string | null;
  media: UploadedMedia[];
}
