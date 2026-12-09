import { withModuleGate, type FeatureModule } from '@/core/modules';

import { RecentPostsSection } from './components/RecentPostsSection';
import { manifest } from './manifest';
import { CreateScreen as CreateScreenBase } from './screens/CreateScreen';

export const socialModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'social.recent-posts', order: 50, component: RecentPostsSection }],
  },
};

export const CreateScreen = withModuleGate(manifest.id, CreateScreenBase);
export { PostCard } from './components/PostCard';
export { useRecentPosts } from './hooks/usePosts';
export type { Post, PostMedia } from './types';
