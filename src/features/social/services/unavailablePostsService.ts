import { translate } from '../../../core/i18n/translate.ts';
import { fail } from '../../../shared/utils/result.ts';
import type { PostsService } from './postsService.ts';

const no = () => Promise.resolve(fail<never>('not_configured', translate('messages.errors.notConfigured')));

/** Used when no backend is configured. It never invents posts: every call answers `not_configured`. */
export const unavailablePostsService: PostsService = {
  source: 'unavailable',
  feed: no, userPosts: no, tagPosts: no, communityPosts: no, get: no, trending: no, myCommunities: no, tagStats: no, followTag: no,
  publish: no, edit: no, remove: no, setLike: no,
  listComments: no, listReplies: no, addComment: no, editComment: no, removeComment: no, setCommentLike: no,
  signedUrls: () => Promise.resolve({}),
};
