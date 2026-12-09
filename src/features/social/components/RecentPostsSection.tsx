import { View } from 'react-native';

import { QueryBoundary, SectionHeader } from '@/shared/components';

import { useRecentPosts } from '../hooks/usePosts';

import { PostCard } from './PostCard';

export function RecentPostsSection() {
  const query = useRecentPosts();
  return (
    <View>
      <SectionHeader title="Recent posts" subtitle="From people and communities you follow" />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={2}
        emptyTitle="Nothing here yet"
        emptyDescription="Posts from people you follow will show up here."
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
