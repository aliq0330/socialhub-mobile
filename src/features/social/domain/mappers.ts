import type {
  CommunityRef,
  LikeState,
  MediaKind,
  PersonRef,
  Post,
  PostComment,
  PostMedia,
  PostVisibility,
  TrendingTag, CommentImage, TagStats } from '../types/index.ts';

type Json = Record<string, unknown>;

const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function mapPerson(v: unknown): PersonRef | null {
  const o = obj(v);
  const id = o ? str(o.id) : null;
  if (!o || !id) return null;
  return { id, username: str(o.username), displayName: str(o.display_name), avatarUrl: str(o.avatar_url) };
}

function mapCommunity(v: unknown): CommunityRef | null {
  const o = obj(v);
  const id = o ? str(o.id) : null;
  if (!o || !id) return null;
  return { id, name: str(o.name) ?? '', slug: str(o.slug) };
}

function mapMedia(v: unknown): PostMedia | null {
  const o = obj(v);
  const bucket = o ? str(o.bucket) : null;
  const path = o ? str(o.path) : null;
  if (!o || !bucket || !path) return null;
  const kind: MediaKind = o.kind === 'video' ? 'video' : 'image';
  return { kind, bucket, path, mime: str(o.mime) ?? '', width: numOrNull(o.width), height: numOrNull(o.height), durationMs: numOrNull(o.duration_ms) };
}

const VISIBILITIES: readonly PostVisibility[] = ['public', 'friends', 'community'];

export function mapPost(v: unknown): Post | null {
  const o = obj(v);
  const id = o ? str(o.id) : null;
  const author = o ? mapPerson(o.author) : null;
  if (!o || !id || !author) return null;
  const visibility = VISIBILITIES.find((x) => x === o.visibility) ?? 'friends';
  return {
    id,
    author,
    body: str(o.body) ?? '',
    visibility,
    community: mapCommunity(o.community),
    venueId: str(o.venue_id),
    media: (Array.isArray(o.media) ? o.media : []).map(mapMedia).filter((m): m is PostMedia => m !== null),
    likeCount: num(o.like_count),
    commentCount: num(o.comment_count),
    likedByMe: o.liked_by_me === true,
    createdAt: str(o.created_at) ?? new Date(0).toISOString(),
    editedAt: str(o.edited_at),
    mine: o.mine === true,
    canModerate: o.can_moderate === true,
  };
}

export function mapPosts(v: unknown): Post[] {
  return (Array.isArray(v) ? v : []).map(mapPost).filter((p): p is Post => p !== null);
}

function mapCommentImage(v: unknown): CommentImage | null {
  const o = obj(v);
  const bucket = o ? str(o.bucket) : null;
  const path = o ? str(o.path) : null;
  if (!o || !bucket || !path) return null;
  return { bucket, path, width: typeof o.width === 'number' ? o.width : null, height: typeof o.height === 'number' ? o.height : null };
}

export function mapComment(v: unknown): PostComment | null {
  const o = obj(v);
  const id = o ? str(o.id) : null;
  const postId = o ? str(o.post_id) : null;
  if (!o || !id || !postId) return null;
  return {
    id,
    postId,
    parentId: str(o.parent_id),
    author: mapPerson(o.author),
    replyTo: mapPerson(o.reply_to),
    body: str(o.body) ?? '',
    image: mapCommentImage(o.image),
    deleted: o.deleted === true,
    likeCount: num(o.like_count),
    replyCount: num(o.reply_count),
    likedByMe: o.liked_by_me === true,
    createdAt: str(o.created_at) ?? new Date(0).toISOString(),
    editedAt: str(o.edited_at),
    mine: o.mine === true,
    canModerate: o.can_moderate === true,
  };
}

export function mapComments(v: unknown): PostComment[] {
  return (Array.isArray(v) ? v : []).map(mapComment).filter((c): c is PostComment => c !== null);
}

export function mapTrending(v: unknown): TrendingTag[] {
  const out: TrendingTag[] = [];
  for (const item of Array.isArray(v) ? v : []) {
    const o = obj(item);
    const tag = o ? str(o.tag) : null;
    if (o && tag) out.push({ tag, postCount: num(o.post_count), authorCount: num(o.author_count) });
  }
  return out;
}

export function mapTagStats(v: unknown): TagStats {
  const o = obj(v) ?? {};
  return { posts: num(o.posts), people: num(o.people), today: num(o.today), following: o.following === true };
}

export function mapCommunities(v: unknown): CommunityRef[] {
  return (Array.isArray(v) ? v : []).map(mapCommunity).filter((c): c is CommunityRef => c !== null);
}

export function mapLike(v: unknown): LikeState {
  const o = obj(v);
  return { liked: o?.liked === true, likeCount: num(o?.like_count) };
}

/** Files the server wants removed after a post was deleted. */
export function mapDeletedFiles(v: unknown): Array<{ bucket: string; path: string }> {
  const o = obj(v);
  const out: Array<{ bucket: string; path: string }> = [];
  for (const f of Array.isArray(o?.files) ? (o?.files as unknown[]) : []) {
    const x = obj(f);
    const bucket = x ? str(x.bucket) : null;
    const path = x ? str(x.path) : null;
    if (bucket && path) out.push({ bucket, path });
  }
  return out;
}
