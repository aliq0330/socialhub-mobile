import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { leftToRight } from '@/core/theme';
import { CHAT_SHARE_CARD_EXTENSION, type ChatShareCard } from '@/features/chat/public';

import { FeedSection } from './components/FeedSection';
import { SharedPostCard } from './components/SharedPostCard';
import { MyPostsSection, PublicPostsSection } from './components/UserPostsSection';
import { manifest } from './manifest';
import { CommunityPostsScreen as CommunityPostsScreenBase } from './screens/CommunityPostsScreen';
import { ComposePostScreen as ComposePostScreenBase } from './screens/ComposePostScreen';
import { CreateScreen as CreateScreenBase } from './screens/CreateScreen';
import { PostDetailScreen as PostDetailScreenBase } from './screens/PostDetailScreen';
import { PostMediaScreen as PostMediaScreenBase } from './screens/PostMediaScreen';
import { TagScreen as TagScreenBase } from './screens/TagScreen';

const publicProfileSection: PublicProfileSection = {
  id: 'social.posts',
  order: 40,
  component: withSectionGate(manifest.id, PublicPostsSection),
};

const sharedPost: ChatShareCard<'post'> = { kind: 'post', component: SharedPostCard };

export const socialModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'social.feed', order: 50, component: withSectionGate(manifest.id, FeedSection) }],
    profileSections: [{ id: 'social.my-posts', order: 40, component: withSectionGate(manifest.id, MyPostsSection) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection], [CHAT_SHARE_CARD_EXTENSION]: [sharedPost] },
};

export const CreateScreen = withModuleGate(manifest.id, CreateScreenBase);
export const PostDetailScreen = withModuleGate(manifest.id, PostDetailScreenBase);
export const PostMediaScreen = withModuleGate(manifest.id, leftToRight(PostMediaScreenBase));
export const ComposePostScreen = withModuleGate(manifest.id, ComposePostScreenBase);
export const TagScreen = withModuleGate(manifest.id, TagScreenBase);
export const CommunityPostsScreen = withModuleGate(manifest.id, CommunityPostsScreenBase);
export { TrendingTags } from './components/TrendingTags';
export type { Post, PostMedia } from './types';
