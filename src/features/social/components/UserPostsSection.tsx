import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useCurrentUserId, type PublicProfileSectionProps } from '@/features/account/public';
import { EmptyState, ErrorState, LoadingState, SectionHeader } from '@/shared/components';

import { useUserPosts } from '../hooks/postQueries';
import { postsService } from '../services';

import { PostGrid } from './PostGrid';

/** The posts of one person (on their public profile, and on my own profile). What I may not see of theirs is not listed: the database decides. */
export function UserPostsSection({ userId, isMine }: { userId: string; isMine: boolean }) {
  const t = useT();
  const query = useUserPosts(userId);
  if (postsService.source === 'unavailable') return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={isMine ? t('posts.profile.titleMine') : t('posts.profile.title')} actionLabel={isMine ? t('posts.profile.new') : undefined} onActionPress={isMine ? () => router.push(ROUTES.compose()) : undefined} />
      {query.isPending ? (
        <LoadingState layout="list" count={1} />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data.posts.length === 0 ? (
        <EmptyState
          icon="newspaper-outline"
          title={t('posts.feed.emptyTitle')}
          description={isMine ? t('posts.profile.emptyMine') : t('posts.profile.emptyOther')}
          actionLabel={isMine ? t('posts.profile.newPost') : undefined}
          onAction={isMine ? () => router.push(ROUTES.compose()) : undefined}
        />
      ) : (
        <PostGrid posts={query.data.posts} columns={isMine ? 3 : 2} hasMore={query.hasNextPage} loadingMore={query.isFetchingNextPage} onMore={() => void query.fetchNextPage()} />
      )}
    </View>
  );
}

/** Section for my own profile page (it takes no props). */
export function MyPostsSection() {
  const me = useCurrentUserId();
  if (!me) return null;
  return <UserPostsSection userId={me} isMine />;
}

/** Section for another person's public profile. */
export function PublicPostsSection({ userId, isMine }: PublicProfileSectionProps) {
  return <UserPostsSection userId={userId} isMine={isMine} />;
}
