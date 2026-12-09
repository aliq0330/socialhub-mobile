export type PostMedia = 'photo' | 'video' | null;

export interface Post {
  id: string;
  authorName: string;
  authorHandle: string;
  body: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  likeCount: number;
  commentCount: number;
  media: PostMedia;
  communityName?: string;
  accent: number;
}

export interface CreateOption {
  id: 'post' | 'photo' | 'video' | 'room' | 'event';
  title: string;
  description: string;
  icon: string;
}
