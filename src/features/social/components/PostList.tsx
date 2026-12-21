import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Button, EmptyState, ErrorState, LoadingState } from '@/shared/components';

import type { Post } from '../types';

import { PostCard } from './PostCard';

type PostPagesQuery = UseInfiniteQueryResult<{ posts: Post[] }, Error>;

interface PostListProps {
  query: PostPagesQuery;
  emptyTitle: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  /** Show only the first posts and no "more" button (a preview inside a profile). */
  limit?: number;
  /** `feed`: the compact card of the home screen (and tag pages). `community`: photo first, no buttons. */
  variant?: 'card' | 'feed' | 'community';
}

/** The posts of one infinite query: loading, error and empty states, the cards, and a "show more" button. */
export function PostList({ query, emptyTitle, emptyDescription, emptyActionLabel, onEmptyAction, limit, variant }: PostListProps) {
  const t = useT();
  if (query.isPending) return <LoadingState layout="list" count={2} />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  const posts = limit ? query.data.posts.slice(0, limit) : query.data.posts;
  if (posts.length === 0) {
    return <EmptyState icon="newspaper-outline" title={emptyTitle} description={emptyDescription} actionLabel={emptyActionLabel} onAction={onEmptyAction} />;
  }
  return (
    <View style={{ gap: 12 }}>
      {posts.map((post) =>
        variant === 'community' ? (
          <PostCard key={post.id} post={post} variant="feed" quiet mediaFirst place="" />
        ) : (
          <PostCard key={post.id} post={post} variant={variant} />
        ),
      )}
      {query.hasNextPage ? (
        <Button
          label={query.isFetchingNextPage ? t('posts.feed.loadingMore') : t('posts.feed.loadMore')}
          variant="secondary"
          fullWidth
          loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}
