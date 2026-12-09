import { delay, hoursFromNow } from '@/shared/utils';

import type { Post } from '../types';

export interface PostsService {
  listRecent(): Promise<Post[]>;
}

const MOCK_POSTS: Post[] = [
  {
    id: 'post-1',
    authorName: 'Maya Chen',
    authorHandle: 'mayachen',
    body: 'Just wrapped the lo-fi room with 120+ listeners. You all picked the best tracks tonight. Same time next week?',
    createdAt: hoursFromNow(-0.4),
    likeCount: 342,
    commentCount: 48,
    media: null,
    communityName: 'Night Owls Radio',
    accent: 0,
  },
  {
    id: 'post-2',
    authorName: 'Diego Alvarez',
    authorHandle: 'diegodev',
    body: 'Prototype of our co-op puzzle game is playable! Looking for 5 testers for the weekend playtest.',
    createdAt: hoursFromNow(-2),
    likeCount: 189,
    commentCount: 27,
    media: 'video',
    communityName: 'Ship It Studio',
    accent: 1,
  },
  {
    id: 'post-3',
    authorName: 'Sofia Rossi',
    authorHandle: 'sofiar',
    body: 'Sunset from last week meetup. Cannot wait to see everyone again in Lisbon.',
    createdAt: hoursFromNow(-5),
    likeCount: 521,
    commentCount: 63,
    media: 'photo',
    accent: 2,
  },
  {
    id: 'post-4',
    authorName: 'Tom Okafor',
    authorHandle: 'tomtrivia',
    body: 'Friday trivia is back with a 90s special. Bring your team name and your worst music takes.',
    createdAt: hoursFromNow(-9),
    likeCount: 97,
    commentCount: 14,
    media: null,
    accent: 3,
  },
];

export const mockPostsService: PostsService = {
  listRecent: () => delay([...MOCK_POSTS]),
};

export const postsService: PostsService = mockPostsService;
