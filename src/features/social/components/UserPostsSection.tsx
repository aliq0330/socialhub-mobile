import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useCurrentUserId, type PublicProfileSectionProps } from '@/features/account/public';
import { SectionHeader } from '@/shared/components';

import { useUserPosts } from '../hooks/postQueries';
import { postsService } from '../services';

import { PostList } from './PostList';

/** The posts of one person (on their public profile, and on my own profile). What I may not see of theirs is not listed: the database decides. */
export function UserPostsSection({ userId, isMine }: { userId: string; isMine: boolean }) {
  const t = useT();
  const query = useUserPosts(userId);
  if (postsService.source === 'unavailable') return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={isMine ? t('posts.profile.titleMine') : t('posts.profile.title')} actionLabel={isMine ? t('posts.profile.new') : undefined} onActionPress={isMine ? () => router.push(ROUTES.compose()) : undefined} />
      <PostList
        query={query}
        emptyTitle={t('posts.feed.emptyTitle')}
        emptyDescription={isMine ? t('posts.profile.emptyMine') : t('posts.profile.emptyOther')}
        emptyActionLabel={isMine ? t('posts.profile.newPost') : undefined}
        onEmptyAction={isMine ? () => router.push(ROUTES.compose()) : undefined}
      />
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
