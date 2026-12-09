import { View } from 'react-native';

import { QueryBoundary, SectionHeader } from '@/shared/components';

import { useRecentPosts } from '../hooks/usePosts';

import { PostCard } from './PostCard';
import { useT } from '@/core/i18n';

export function RecentPostsSection() {
  const t = useT();
  const query = useRecentPosts();
  return (
    <View>
      <SectionHeader title={t('create.recentPostsSection.recentPosts')} subtitle={t('create.recentPostsSection.peopleCommunitiesFollow')} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={2}
        emptyTitle={t('create.recentPostsSection.nothingHereYet')}
        emptyDescription={t('create.recentPostsSection.postsPeopleFollowShowUp')}
        emptyIcon="newspaper-outline"
      >
        {(posts) => (
          <View style={{ gap: 12 }}>
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </View>
        )}
      </QueryBoundary>
    </View>
  );
}
